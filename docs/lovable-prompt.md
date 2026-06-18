# Lovable build prompt

Paste this into Lovable to generate the StaffFlow UI. Then connect your Supabase project
(Lovable has a native Supabase integration) and point the "Find matches" button at the
`match-candidates` edge function.

---

## Prompt to paste

> Build "StaffFlow", an internal tool for recruiters at a staffing agency. Clean, modern,
> professional B2B SaaS look — light theme, plenty of whitespace, a left sidebar.
>
> **Pages:**
> 1. **Assignments** (home): a list of open client assignments as cards. Each card shows the
>    client name, role, required skills (as tags), minimum years, location, and max hourly rate.
>    Each card has a primary button "Find matches".
> 2. **Match results**: when "Find matches" is clicked, call my Supabase edge function
>    `match-candidates` with `{ assignment_id }`. Show the returned ranked shortlist as a table:
>    candidate name, title, a match score shown as a colored badge (green 80+, amber 60-79,
>    grey below), verified skills as tags, and the AI justification text.
>    - If a row has `needs_review: true`, show an amber "Needs human review" pill and a subtle
>      warning icon — do NOT hide it, the recruiter must see flagged candidates.
>    - Each row has an "Approve" and "Skip" button (approve can just update local state for the PoC).
>
> **Data:** read assignments and candidates from Supabase tables `assignments` and `candidates`.
> The matching/scoring is done by the `match-candidates` edge function, not in the frontend.
>
> Keep it to these two pages. Make it feel trustworthy and enterprise-ready.

---

## After Lovable generates it
1. Connect Supabase, run `supabase/schema.sql` to create + seed tables.
2. Deploy the edge function and set `ANTHROPIC_API_KEY` (see README).
3. Wire the "Find matches" button to the function; confirm flagged candidates render.
4. Take a screenshot → `docs/screenshot.png`, record a 60s Loom, drop the link in the README.
5. Connect Lovable to GitHub so the frontend lands in this repo alongside the docs/backend.
