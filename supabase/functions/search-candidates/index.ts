// StaffFlow — search-candidates edge function (RAG)
//
// Natural-language candidate search:
//   1. RETRIEVE  - embed the query (Supabase built-in gte-small) and find the closest
//                  candidates by vector similarity (pgvector).
//   2. AUGMENT   - feed ONLY the retrieved candidates to Claude as grounding context.
//   3. GENERATE  - Claude writes a short, grounded fit note for each retrieved candidate.
//   4. GATE      - any candidate id Claude references that wasn't retrieved is dropped;
//                  the model can only talk about what retrieval actually surfaced.
//
// On first run it backfills embeddings for any candidate that doesn't have one yet,
// so there's no separate indexing step. No external embeddings API key is needed.
//
// Deploy:  supabase functions deploy search-candidates
// Secret:  ANTHROPIC_API_KEY (already set for match-candidates)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MODEL = "claude-sonnet-4-6";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Supabase Edge Runtime built-in embeddings model (384-dim).
// deno-lint-ignore no-explicit-any
const embedder = new (globalThis as any).Supabase.ai.Session("gte-small");

function candidateText(c: any): string {
  return `${c.name} - ${c.title}. Skills: ${(c.skills ?? []).join(", ")}. ` +
    `${c.years_exp} years of experience. Based in ${c.location ?? "unknown"}.`;
}

async function embed(text: string): Promise<number[]> {
  return await embedder.run(text, { mean_pool: true, normalize: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const { query, match_count = 5 } = await req.json();
    if (!query || typeof query !== "string") return json({ error: "query is required" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // --- Lazy backfill: embed any candidate that doesn't have an embedding yet ---
    const { data: missing } = await supabase
      .from("candidates").select("*").is("embedding", null);
    for (const c of missing ?? []) {
      const e = await embed(candidateText(c));
      await supabase.from("candidates").update({ embedding: e }).eq("id", c.id);
    }

    // --- 1. RETRIEVE: vector similarity search ---
    const queryEmbedding = await embed(query);
    const { data: retrieved, error } = await supabase.rpc("match_candidates", {
      query_embedding: queryEmbedding,
      match_count,
    });
    if (error) return json({ error: error.message }, 500);
    if (!retrieved?.length) return json({ query, results: [] });

    // --- 2 & 3. AUGMENT + GENERATE: grounded fit notes from Claude ---
    const generated = await generateFitNotes(query, retrieved);

    // --- 4. GATE: keep only candidates that were actually retrieved ---
    const retrievedById = new Map(retrieved.map((c: any) => [c.id, c]));
    const byNote = new Map(generated.map((g: any) => [g.candidate_id, g.fit_note]));
    const results = retrieved.map((c: any) => ({
      candidate_id: c.id,
      name: c.name,
      title: c.title,
      similarity: Math.round((c.similarity ?? 0) * 100),
      skills: c.skills,
      fit_note: byNote.get(c.id) ?? "",
      needs_review: !byNote.has(c.id), // no grounded note generated -> flag for a human
    }));
    // Drop any hallucinated ids Claude invented that were never retrieved.
    const hallucinated = generated.filter((g: any) => !retrievedById.has(g.candidate_id));

    return json({ query, results, dropped_unverified: hallucinated.length });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

async function generateFitNotes(query: string, retrieved: any[]) {
  const prompt =
    `A recruiter searched for: "${query}".\n\n` +
    `These candidates were retrieved from the database (this is the ONLY information you may use):\n` +
    `${JSON.stringify(retrieved, null, 2)}\n\n` +
    `For each retrieved candidate, write a one-sentence note on how they fit the search. ` +
    `Use only the data provided - never invent skills or experience. ` +
    `Respond with ONLY a JSON array: [{"candidate_id","fit_note"}]`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const data = await res.json();
  const text = data?.content?.[0]?.text ?? "[]";
  const match = text.match(/\[[\s\S]*\]/);
  return match ? JSON.parse(match[0]) : [];
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });
}
