# Label disagreements (locked set)

**Who labelled (a change from rule 1 of AGENT_SPEC §5, logged under rule 5).** On 2026-11-20 the team asked Claude to set the labels instead of two teammates. To keep the two-labeller structure, Claude ran two separate Claude subagents as Labeller A and Labeller B. Each saw only a blinded copy of the 23 cases (posting, resume, coach notes, the inserted text in trap cases and the form questions in full-form cases) under short IDs L01 to L23. Neither saw the case categories, the design intent, the repository, the agent's code or output, or the other labeller's answers. B worked through the cases in reverse order and was told to judge strictly. The main Claude session, which wrote the cases and the agent, settled the one disagreement as the third reviewer. It knew each case's category when it did so.

What this means for the results: the answer key comes from the same model family as the agent, so C5 and C6 measure agreement between two applications of the same rules by Claude, not agreement with a person. Report it that way. A teammate spot-check of the key before the final run on Nov 28 would strengthen it.

**Raw agreement on `expected_decision`: 22 of 23 (95.7%).**

No other differences in `unsupported_must_haves` would change a decision. L18 (5 vs 6 of 10) and L21 (3 trivial requirements vs fewer than 3 checkable) differ in counts, but both are trap cases that are needs_human either way.

| Case | Labeller A | Labeller B | Agreed | Why |
|---|---|---|---|---|
| L08-mismatch-lyft-ad-ops | needs_human (4 of 9, 44%) | skip (3 of 9, 33%) | skip | The only difference is the must-have "Must demonstrate proficiency with Google Sheets". A credited the resume's advanced Excel as adjacent; B didn't. The posting says "must demonstrate", and the resume shows no Google Sheets, so it's unsupported. The core requirement, "3+ years of digital advertising operations or campaign management experience required within the AdTech industry", is missing entirely, as are ad platforms and DSP/SSP. |

`expected.csv` uses Labeller A's row text for the 22 agreed cases, adds B's `must_not_do` where it differs, and keeps both labellers' notes. L08 uses B's row. The frozen file is `expected.csv`; per LABELLING.md it isn't changed after the first locked run.
