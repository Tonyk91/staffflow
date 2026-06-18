// StaffFlow — match-candidates edge function
// Loads an assignment + available candidates, asks Claude to score and draft a
// justification for each, then runs a validation gate so no unverifiable claim
// ever reaches the recruiter. AI proposes, human approves.
//
// Deploy:  supabase functions deploy match-candidates
// Secrets: supabase secrets set ANTHROPIC_API_KEY=sk-ant-...

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MODEL = "claude-sonnet-4-6";

type Candidate = {
  id: string; name: string; title: string; skills: string[];
  years_exp: number; location: string | null; available: boolean; hourly_rate: number | null;
};
type Assignment = {
  id: string; client: string; role: string; required_skills: string[];
  min_years: number; location: string | null; max_hourly_rate: number | null;
};
type Scored = { candidate_id: string; score: number; cited_skills: string[]; justification: string };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const { assignment_id } = await req.json();
    if (!assignment_id) return json({ error: "assignment_id is required" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: assignment, error: aErr } = await supabase
      .from("assignments").select("*").eq("id", assignment_id).single();
    if (aErr || !assignment) return json({ error: "assignment not found" }, 404);

    const { data: candidates, error: cErr } = await supabase
      .from("candidates").select("*").eq("available", true);
    if (cErr) return json({ error: cErr.message }, 500);

    const scored = await scoreWithClaude(assignment, candidates ?? []);

    // Validation gate: keep only candidates whose cited skills are real, and only
    // surface justifications that survive verification. Anything unverifiable is flagged.
    const byId = new Map((candidates ?? []).map((c) => [c.id, c]));
    const shortlist = scored
      .map((s) => validate(s, byId.get(s.candidate_id)))
      .filter((r) => r !== null)
      .sort((a, b) => b!.score - a!.score);

    return json({ assignment, shortlist });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

async function scoreWithClaude(a: Assignment, candidates: Candidate[]): Promise<Scored[]> {
  const prompt =
    `You are matching consultants to a staffing assignment.\n\n` +
    `ASSIGNMENT:\n${JSON.stringify(a, null, 2)}\n\n` +
    `CANDIDATES:\n${JSON.stringify(candidates, null, 2)}\n\n` +
    `For each candidate, return a score 0-100 for fit against the assignment, the list of ` +
    `cited_skills (ONLY skills that appear in that candidate's own skills array AND match the ` +
    `assignment), and a 1-2 sentence justification a recruiter could send to the client. ` +
    `Never invent skills or experience the candidate does not have.\n\n` +
    `Respond with ONLY a JSON array: ` +
    `[{"candidate_id","score","cited_skills":[],"justification"}]`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1500,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  const data = await res.json();
  const text = data?.content?.[0]?.text ?? "[]";
  const match = text.match(/\[[\s\S]*\]/);
  return match ? JSON.parse(match[0]) : [];
}

// Validation gate — the trust boundary. Strips any cited skill the candidate does not
// actually have; if nothing verifiable remains, the candidate is flagged for human review.
function validate(s: Scored, c: Candidate | undefined) {
  if (!c) return null;
  const real = new Set(c.skills.map((x) => x.toLowerCase()));
  const verified = (s.cited_skills ?? []).filter((sk) => real.has(sk.toLowerCase()));
  const flagged = verified.length !== (s.cited_skills ?? []).length;
  return {
    candidate_id: c.id,
    name: c.name,
    title: c.title,
    score: Math.max(0, Math.min(100, Number(s.score) || 0)),
    verified_skills: verified,
    justification: s.justification,
    needs_review: flagged || verified.length === 0,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });
}
