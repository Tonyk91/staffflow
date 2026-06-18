// Evals for the validation gate — proof that AI output is verified, not assumed.
// Run:  deno test evals/validation_gate.test.ts
//
// The gate is the trust boundary of StaffFlow. These cases lock in that:
//   1. a real, matching skill passes through,
//   2. a hallucinated skill the candidate does NOT have is stripped + flagged,
//   3. a candidate with zero verifiable skills is routed to human review.

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

// Gate logic mirrored from supabase/functions/match-candidates/index.ts
function validate(
  s: { candidate_id: string; score: number; cited_skills: string[]; justification: string },
  c: { id: string; name: string; title: string; skills: string[] } | undefined,
) {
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

const alva = { id: "1", name: "Alva Lind", title: "Fullstack Developer", skills: ["react", "typescript", "node"] };

Deno.test("real matching skill passes through clean", () => {
  const r = validate(
    { candidate_id: "1", score: 88, cited_skills: ["react", "typescript"], justification: "Strong React/TS match." },
    alva,
  )!;
  assertEquals(r.verified_skills, ["react", "typescript"]);
  assertEquals(r.needs_review, false);
});

Deno.test("hallucinated skill is stripped and the candidate is flagged", () => {
  // Model claims 'kubernetes' — Alva does not have it. Gate must catch this.
  const r = validate(
    { candidate_id: "1", score: 90, cited_skills: ["react", "kubernetes"], justification: "..." },
    alva,
  )!;
  assertEquals(r.verified_skills, ["react"]);
  assertEquals(r.needs_review, true);
});

Deno.test("no verifiable skills -> routed to human review", () => {
  const r = validate(
    { candidate_id: "1", score: 70, cited_skills: ["go", "rust"], justification: "..." },
    alva,
  )!;
  assertEquals(r.verified_skills, []);
  assertEquals(r.needs_review, true);
});

Deno.test("score is clamped to 0-100", () => {
  const r = validate(
    { candidate_id: "1", score: 140, cited_skills: ["react"], justification: "..." },
    alva,
  )!;
  assertEquals(r.score, 100);
});
