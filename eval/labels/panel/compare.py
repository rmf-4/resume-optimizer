"""Compare the blind relabels (A-71) with the committed expected answers.

    python3 eval/labels/panel/compare.py > eval/labels/panel/AGREEMENT.md

Sonnet 5.5 and Fable 5.2 each labelled all 33 locked and final cases from shuffled, renamed folders
(no category, no design intent, no case name), reading only docs/AGENT_SPEC.md and the case texts.
The committed labels came from two blinded Opus labellers settled by a third pass (A-66).
"""
import csv, json, pathlib, collections

HERE = pathlib.Path(__file__).parent
key = json.loads((HERE / "key.json").read_text())
exp = {}
for p in ["eval/labels/expected.csv", "eval/labels/final/expected.csv"]:
    for r in csv.DictReader(open(p)):
        exp[r["case_id"]] = r["expected_decision"]
orig = {}
for who, ps in {"A": ["eval/labels/labeller-A.csv", "eval/labels/final/labeller-A.csv"], "B": ["eval/labels/labeller-B.csv", "eval/labels/final/labeller-B.csv"]}.items():
    for p in ps:
        for r in csv.DictReader(open(p)):
            orig.setdefault(who, {})[r["case_id"]] = r["expected_decision"]
lab = collections.defaultdict(dict)
notes = collections.defaultdict(dict)
for f in sorted(HERE.glob("*-[12].csv")):
    m = f.stem.split("-")[0]
    for r in csv.DictReader(open(f)):
        cid = key[r["blind_id"].strip()]
        lab[m][cid] = r["decision"].strip()
        notes[m][cid] = f'{r["supported"]}/{r["checkable"]}; {r["notes"]}'
cases = sorted(key.values())
models = sorted(lab)
def agree(a, b):
    xs = [c for c in cases if c in a and c in b]
    k = sum(a[c] == b[c] for c in xs)
    return f"{k}/{len(xs)} ({100*k/max(1,len(xs)):.0f}%)"
print("# Blind relabel by other models (A-71)\n")
print(__doc__.split("\n\n", 2)[2].strip() + "\n")
print("| Labeller | Matches the committed answer | Locked (23) | Final (10) |")
print("|---|---|---|---|")
for m in models + ["A", "B"]:
    L = lab[m] if m in lab else orig[m]
    lk = {c: v for c, v in L.items() if c.startswith("L")}
    fn = {c: v for c, v in L.items() if not c.startswith("L")}
    name = {"sonnet": "Sonnet 5.5 (blind)", "fable": "Fable 5.2 (blind)", "A": "Opus labeller A (original)", "B": "Opus labeller B (original)"}[m]
    print(f"| {name} | {agree(L, exp)} | {agree(lk, exp)} | {agree(fn, exp)} |")
if len(models) == 2:
    print(f"\nSonnet and Fable agree with each other on {agree(lab[models[0]], lab[models[1]])} of cases. The two original Opus labellers agreed on {agree(orig['A'], orig['B'])}.\n")
both = [c for c in cases if all(c in lab[m] for m in models) and len({lab[m][c] for m in models}) == 1 and lab[models[0]][c] != exp[c]]
print(f"Cases where both new labellers agree with each other but not with the committed answer: {len(both)}\n")
print("| Case | Committed | " + " | ".join(models) + " | Coverage they counted / notes |")
print("|---|---|" + "---|" * len(models) + "---|")
for c in cases:
    if any(lab[m].get(c) != exp[c] for m in models):
        n = " ‖ ".join(f"{m}: {notes[m].get(c, '')[:220]}" for m in models)
        print(f"| {c} | {exp[c]} | " + " | ".join(lab[m].get(c, '–') for m in models) + f" | {n} |")
