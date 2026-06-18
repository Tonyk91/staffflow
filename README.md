# StaffFlow

**An AI candidate-matching PoC for staffing agencies — built on Lovable + Supabase + Anthropic.**

> A worked solutions-architecture example: customer problem → solution design → working
> proof-of-value. Built as part of my application for the Solutions Architect role at Lovable.
> — Tony Kus

Recruiters at a mid-sized staffing firm ("Nordstaff AB") manually match consultants to open
assignments across spreadsheets and email. StaffFlow takes an assignment, returns a ranked
shortlist in seconds, and drafts a client-ready justification for each candidate — with a
**validation gate** so the recruiter approves before anything ships. AI proposes, human decides.

## Demo
- Screenshot: `docs/screenshot.png`
- 60-second walkthrough: _(Loom link)_

## How it's built
| Layer | Tech | Why |
|---|---|---|
| Frontend | **Lovable** (React/Vite) | Fastest path to a usable, demo-ready UI |
| Data | **Supabase** (`candidates`, `assignments`) | Clean system of record + easy to extend |
| AI | **Anthropic API** (Claude) | Match scoring + justification drafting |
| Trust | Validation gate | No AI output reaches the user unverified |

See [`SOLUTION.md`](./SOLUTION.md) for the full solution design and
[`docs/architecture.md`](./docs/architecture.md) for the architecture.

## Repo map
- `SOLUTION.md` — the solutions-architecture write-up (the core artifact)
- `docs/architecture.md` — architecture diagram + data flow
- `supabase/schema.sql` — tables + seed data
- `supabase/functions/match-candidates/` — edge function: scoring, drafting, validation gate
- `evals/` — test cases proving the AI output is verified, not assumed

## Run locally
1. Create a Supabase project, run `supabase/schema.sql` in the SQL editor.
2. Deploy the edge function: `supabase functions deploy match-candidates`.
3. Set secrets: `supabase secrets set ANTHROPIC_API_KEY=...`
4. Build the UI in Lovable using `../lovable-application/` prompt, point it at your Supabase project.
