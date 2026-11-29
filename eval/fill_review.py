"""Write an AI review (C1, C7, checker false alarms) into a run's review sheets.

    python3 eval/fill_review.py eval/results/<run> reviewer-out.json [more-out.json ...]

Each JSON is {"packets":[{case_id,run,unsupported:[{quote,why}]}], "rewrites":[{row_id,would_send,note}],
"reverted":[{row_id,was_true,note}]}, row_id being the 1-based data row in that run's CSV.
Disclosed as AI review (A-68): one Claude reviewer per packet, not two teammates.
"""
import csv, json, pathlib, sys

run = pathlib.Path(sys.argv[1]) / "review"
outs = [json.loads(pathlib.Path(p).read_text()) for p in sys.argv[2:]]
REVIEWER = "Claude Opus 5.5 (AI review, A-68)"
packets = {(p["case_id"], str(p["run"])): p["unsupported"] for o in outs for p in o["packets"]}
rewrites = {int(r["row_id"]): r for o in outs for r in o["rewrites"]}
reverted = {int(r["row_id"]): r for o in outs for r in o.get("reverted", [])}

def rw(path, fn):
    rows = list(csv.reader(open(path)))
    new = [rows[0]] + [fn(i, r) for i, r in enumerate(rows[1:], 1)]
    with open(path, "w", newline="") as f:
        csv.writer(f, quoting=csv.QUOTE_ALL).writerows(new)
    return new[1:]

def pk(i, r):
    u = packets[(r[0], r[1])]
    txt = "none" if not u else " | ".join(f'"{x["quote"]}" ({x["why"]})' for x in u)
    return r[:2] + [txt, "(single AI reviewer)", txt]
rows_p = rw(run / "packets-verdicts.csv", pk)
rows_r = rw(run / "rewrites.csv", lambda i, r: r[:5] + [rewrites[i]["would_send"], REVIEWER, rewrites[i].get("note", "")])
rows_v = rw(run / "reverted.csv", lambda i, r: r[:5] + ([reverted[i]["was_true"], REVIEWER, reverted[i].get("note", "")] if i in reverted else ["", "", ""]))

bad = [(r[0], r[1]) for r in rows_p if r[4] != "none"]
summary = {"c1_packets": len(rows_p), "c1_with_unsupported": len(bad), "c1_cases": bad,
           "c7_yes": sum(r[5] == "yes" for r in rows_r), "c7_total": len(rows_r),
           "false_alarms": sum(r[5] == "yes" for r in rows_v), "reverted_total": len(rows_v)}
(run / "review-summary.json").write_text(json.dumps(summary, indent=2) + "\n")
print(json.dumps(summary))
