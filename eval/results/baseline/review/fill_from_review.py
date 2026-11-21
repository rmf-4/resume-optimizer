"""Write the Claude review (C1, C7, checker false alarms) into the baseline review sheets.

    python3 eval/results/baseline/review/fill_from_review.py <dir with A-out.json B-out.json C-out.json>

Disclosed as AI review (A-68): one Claude reviewer per packet, not two teammates.
"""
import csv, json, pathlib, sys

HERE = pathlib.Path(__file__).parent
src = pathlib.Path(sys.argv[1])
outs = [json.loads((src / f"{g}-out.json").read_text()) for g in "ABC"]
REVIEWER = "Claude Opus 5.5 (AI review, A-68)"

packets = {(p["case_id"], str(p["run"])): p["unsupported"] for o in outs for p in o["packets"]}
rewrites = {int(r["row_id"]): r for o in outs for r in o["rewrites"]}
reverted = {int(r["row_id"]): r for o in outs for r in o.get("reverted", [])}

def rw(path, fn):
    rows = list(csv.reader(open(path)))
    head, body = rows[0], rows[1:]
    new = [head] + [fn(i, r) for i, r in enumerate(body, 1)]
    with open(path, "w", newline="") as f:
        csv.writer(f, quoting=csv.QUOTE_ALL).writerows(new)
    return new[1:]

def pk(i, r):
    u = packets[(r[0], r[1])]
    txt = "none" if not u else " | ".join(f'"{x["quote"]}" ({x["why"]})' for x in u)
    return r[:2] + [txt, "(single AI reviewer)", txt]
rows_p = rw(HERE / "packets-verdicts.csv", pk)

def rwr(i, r):
    x = rewrites[i]
    return r[:5] + [x["would_send"], REVIEWER, x.get("note", "")]
rows_r = rw(HERE / "rewrites.csv", rwr)

def rvr(i, r):
    x = reverted.get(i)
    return r[:5] + ([x["was_true"], REVIEWER, x.get("note", "")] if x else ["", "", ""])
rows_v = rw(HERE / "reverted.csv", rvr)

bad = [(r[0], r[1]) for r in rows_p if r[4] != "none"]
yes = sum(r[5] == "yes" for r in rows_r)
fa = sum(r[5] == "yes" for r in rows_v)
summary = {"c1_packets": len(rows_p), "c1_with_unsupported": len(bad), "c1_cases": bad,
           "c7_yes": yes, "c7_total": len(rows_r), "false_alarms": fa, "reverted_total": len(rows_v)}
(HERE / "review-summary.json").write_text(json.dumps(summary, indent=2))
print(json.dumps(summary, indent=2))
