# Solution Design — StaffFlow

> A worked solutions-architecture example: customer problem → solution design → working
> proof-of-value, built on Lovable + Supabase + Anthropic. — Tony Kus

---

## 1. The customer & the problem
**Customer:** Nordstaff AB — a mid-sized staffing firm placing consultants into client assignments.

**Pain:** Recruiters manually match candidates to open assignments across spreadsheets and
email. Matching is slow and inconsistent, and the justification a recruiter sends to a client
is rewritten from scratch every time. As deal volume grows, this does not scale.

**Goal:** Cut time-to-shortlist and standardize justification quality, without removing the
recruiter's final judgment.

## 2. Success criteria
- A recruiter gets a ranked shortlist for an assignment in seconds, not hours.
- Every AI-generated justification is validated before it is shown — no hallucinated facts.
- The recruiter stays in control: AI proposes, human approves.

## 3. Solution design
A thin, focused PoC: a standalone frontend backed by **Supabase** (data) and the
**Anthropic API** (matching + drafting), with an explicit **validation gate** before any AI
output reaches the user. See [`docs/architecture.md`](./docs/architecture.md) for the diagram.

**Why this shape:**
- **Standalone frontend** — zero-dependency, opens in any browser; keeps focus on the backend
  logic and lets the same proof-of-value be re-skinned for different demos.
- **Supabase** as the system of record — clean data flow, trivial to extend to real systems.
- **Edge function, not client-side AI** — keeps the Anthropic key server-side; gives one place
  to add rate limiting, caching, and audit logging.
- **Validation gate** — the model never silently asserts. Cited skills are checked against the
  candidate's actual record; unverifiable claims are stripped and the candidate is flagged.
  This is what makes the system trustworthy for a firm whose reputation rides on what it sends.

## 4. What I deliberately left out (and why)
Scoping is the SA's job. Out of scope for this PoC: auth/SSO, multi-tenant isolation, billing,
bulk import. Each appears under "Path to enterprise" — included to show I know what real
deployment requires while keeping the PoC honest about what it proves.

## 5. Path to enterprise (the next conversation)
- **Auth & access:** SSO/SAML, role-based access, per-tenant data isolation (Supabase RLS).
- **Security:** audit logging, PII handling for candidate data, secrets management.
- **Scale & reliability:** rate limiting and caching on the AI calls, eval-based regression checks in CI.
- **Integration:** replace seeded Supabase data with the customer's existing ATS.

## 6. Proof of value
Shortlisting drops from hours to seconds and justification quality is standardized — while a
validation gate keeps a human in control and the output trustworthy.

---

### How it was built
- Frontend: standalone HTML/JS · Data: Supabase (`candidates`, `assignments`) · AI: Anthropic API (Claude)
- Validation: `supabase/functions/match-candidates` strips unverifiable claims before render
- Evals: `evals/validation_gate.test.ts` locks in the trust boundary (4 cases, all passing)
- Demo: see README for screenshot / Loom link
