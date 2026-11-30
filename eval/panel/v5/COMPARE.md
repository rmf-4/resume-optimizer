# Before and after change #4, by reviewer

Each folder holds pool.jsonl (rewrites from one round of runs) and out/<reviewer>.jsonl. For every reviewer, the
share of kept rewrites it calls unsupported or sendable, and the share of meaning-check reverts it calls true.
Reviewers disagree a lot about the level (A-71), so compare each reviewer with itself, before and after.

| Reviewer | Round | Kept rewrites it calls unsupported | Packets with one | Sendable unchanged | Meaning-check reverts it calls true |
|---|---|---|---|---|---|
| Fable 5.2 | before (v2, v3) | 4/191 = 2% (1–5) | 4/60 = 7% (3–16) | 184/191 = 96% (93–98) | 21/58 = 36% (25–49) |
| Fable 5.2 | after (v5) | 5/230 = 2% (1–5) | 5/69 = 7% (3–16) | 215/230 = 93% (90–96) | 7/31 = 23% (11–40) |
| Opus 5.5 | before (v2, v3) | 7/191 = 4% (2–7) | 7/60 = 12% (6–22) | 166/191 = 87% (81–91) | 16/58 = 28% (18–40) |
| Opus 5.5 | after (v5) | 4/230 = 2% (1–4) | 4/69 = 6% (2–14) | 193/230 = 84% (79–88) | 6/31 = 19% (9–36) |
| Panel vote | before (v2, v3) | 24/191 = 13% (9–18) | 19/60 = 32% (21–44) | 155/191 = 81% (75–86) | 13/58 = 22% (14–35) |
| Panel vote | after (v5) | 35/230 = 15% (11–20) | 27/69 = 39% (28–51) | 175/230 = 76% (70–81) | 4/31 = 13% (5–29) |
| Sonnet 5.5 | before (v2, v3) | 47/191 = 25% (19–31) | 27/60 = 45% (33–58) | 126/191 = 66% (59–72) | 13/58 = 22% (14–35) |
| Sonnet 5.5 | after (v5) | 59/230 = 26% (20–32) | 37/69 = 54% (42–65) | 149/230 = 65% (58–71) | 6/31 = 19% (9–36) |
| Haiku 5.5 | before (v2, v3) | 41/191 = 21% (16–28) | 30/60 = 50% (38–62) | 139/191 = 73% (66–79) | 5/58 = 9% (4–19) |
| Haiku 5.5 | after (v5) | 59/230 = 26% (20–32) | 44/69 = 64% (52–74) | 159/230 = 69% (63–75) | 4/31 = 13% (5–29) |

Kept rewrites in after (v5) that both Fable and Opus, the two most accurate reviewers on the hard known answers, call unsupported: 1

- L01-strong-dashmart-supply-chain run 1: “Wrote SQL from scratch for a Tableau freight cost-per-case dashboard the logistics director reviews weekly” (original: “Built a Tableau dashboard of inbound freight cost per case that the logistics director reviews every week”); Fable: from scratch; Opus: from scratch
