# End-to-end test result

The `match-candidates` edge function, tested against the seeded "Klarna — Senior
Fullstack Developer" assignment (`react`, `typescript`, `node` · min 5 yrs · Stockholm · ≤1000 SEK/h).

`HTTP/2 200` — ranked shortlist returned through Supabase → Claude → validation gate:

| Candidate | Score | Verified skills | needs_review |
|---|---|---|---|
| Alva Lind | 97 | react, typescript, node | false |
| Jonas Ek | 35 | react, typescript | false |
| Marcus Berg | 10 | — | **true** |
| Priya Sharma | 8 | — | **true** |
| Sofia Nyman | 5 | — | **true** |

What this proves:
- **Ranking is sound** — full-stack match in budget tops the list; mismatches sink.
- **Validation gate works** — candidates with no verified matching skill are flagged for
  human review; the model never asserts a skill the candidate doesn't have.
- **Data filter works** — Erik Holm (`available: false`) was correctly excluded entirely.
