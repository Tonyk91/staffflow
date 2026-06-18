# Architecture

```mermaid
flowchart LR
    U[Recruiter] -->|selects assignment| L[Lovable frontend]
    L -->|invoke| API[Supabase Edge Function: match-candidates]
    API -->|read| DB[(Supabase\ncandidates + assignments)]
    API -->|score + draft| AI[Anthropic API\nClaude]
    AI --> V{Validation gate}
    V -- pass --> L
    V -- fail --> H[Flag for human review]
    H --> L
```

## Data flow
1. Recruiter selects an open assignment in the Lovable UI.
2. The UI invokes the `match-candidates` edge function with the assignment id.
3. The function loads the assignment and all available candidates from Supabase.
4. Claude scores each candidate against the assignment requirements and drafts a short
   justification for the top matches.
5. **Validation gate:** every draft is checked against the candidate's actual record. Any
   claim that can't be verified from the data is stripped or the candidate is flagged for
   human review — the model never silently asserts facts.
6. The validated, ranked shortlist returns to the UI for the recruiter to approve.

## Design decisions
- **Edge function, not client-side AI calls** — keeps the Anthropic key server-side and lets
  us add rate limiting, caching, and audit logging without touching the frontend.
- **Validation gate as a first-class step** — this is what makes the system trustworthy for a
  staffing firm whose reputation rides on what it sends clients.
- **Stateless scoring** — each match request is self-contained, which keeps the PoC simple and
  makes it straightforward to swap seeded data for a real ATS integration later.
