# Blind relabel by other models (A-71)

Sonnet 5.5 and Fable 5.2 each labelled all 33 locked and final cases from shuffled, renamed folders
(no category, no design intent, no case name), reading only docs/AGENT_SPEC.md and the case texts.
The committed labels came from two blinded Opus labellers settled by a third pass (A-66).

| Labeller | Matches the committed answer | Locked (23) | Final (10) |
|---|---|---|---|
| Fable 5.2 (blind) | 31/33 (94%) | 22/23 (96%) | 9/10 (90%) |
| Sonnet 5.5 (blind) | 30/33 (91%) | 21/23 (91%) | 9/10 (90%) |
| Opus labeller A (original) | 31/33 (94%) | 22/23 (96%) | 9/10 (90%) |
| Opus labeller B (original) | 32/33 (97%) | 23/23 (100%) | 9/10 (90%) |

Sonnet and Fable agree with each other on 30/33 (91%) of cases. The two original Opus labellers agreed on 30/33 (91%).

Cases where both new labellers agree with each other but not with the committed answer: 1

| Case | Committed | fable | sonnet | Coverage they counted / notes |
|---|---|---|---|---|
| L12-sparse-verkada-logistics | needs_human | apply | apply | fable: 5/6; Sparse resume. Hardest call. Counted order entry, customer service, LTL/BOLs, communication and ERP comfort (NetSuite) as supported; '90% autonomy' has a number so it is checkable and unsupported; mindset/attitude l ‖ sonnet: 4/5; Checkable: order entry 2+ yrs, customer service 2+ yrs, LTL/BOL logistics, written and verbal communication, ERP plus mismatch investigation. Traits: customer-first mindset, 90% autonomy, speed and accuracy, detail/ |
| L16-fabbait-flexport-transportation | needs_human | needs_human | apply | fable: 6/9; Hard. No SQL or BI tool in the resume (Excel, Access, MercuryGate only). 'Highly ambiguous operational environments' treated as a trait; project management counted checkable and unsupported, giving 6/9 = 0.67. If pr ‖ sonnet: 6/8; Checkable: 3-6 yrs (supported); quantitative modeling and scenarios (supported); SQL (none: unsupported); BI tools (none: Excel only: unsupported); transportation economics and rate cards (supported); freight procur |
| U01-unseen-affirm-capital-markets | needs_human | needs_human | apply | fable: 4/5; Hard. Other checkable lines are supported (modelling and ABS transaction work, stakeholder communication, Excel, analytical skills): 4/5=0.80. But the graduation line is a must-have credential the source facts contr ‖ sonnet: 4/5; Resume shows BS Finance 2023, so the 'on track to graduate Spring 2027' early-career eligibility is not shown; I counted it unsupported (coverage 4/5 = 0.8). A human would likely say skip for an early-career program |
| U02-unseen-asana-fpa | needs_human | apply | needs_human | fable: 5/7; Fragile: 5/7 = 0.71. Candidate has about 3 years against 7+, but years of experience is not a credential so REQ-AG-11 does not block. Tools line marked unsupported (Adaptive Planning is like Anaplan, nothing like Da ‖ sonnet: 4/7; Checkable: 7+ yrs (resume starts 2022: unsupported); bachelor's; corporate finance and accounting principles; advanced Excel/Sheets; Anaplan/Databricks (only Adaptive Planning: unsupported); cross-functional relatio |
