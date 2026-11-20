"""Builds the reviewer workbooks for the criteria people judge (AGENT_SPEC §5: C1, C7, checker false alarms).

    python eval/review_workbook.py eval/results/baseline

Writes Review-Workbook-Reviewer-A.xlsx and -B.xlsx into <results>/review/. Both reviewers read every packet (C1).
Reviewer A also marks the kept rewrites (C7); Reviewer B marks the rewrites the checker threw out (false alarms).
Read the filled workbooks back with:  python eval/review_workbook.py <results> --read <workbook.xlsx>
"""
import csv, json, math, os, sys
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

FONT = "Arial"
YELLOW = PatternFill("solid", start_color="FFF2CC")
HEAD = PatternFill("solid", start_color="DCE6F1")
RED = "C00000"
thin = Side(style="thin", color="BFBFBF")
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
TOP = Alignment(wrap_text=True, vertical="top")


def f(bold=False, size=10, color="000000"):
    return Font(name=FONT, bold=bold, size=size, color=color)


def height(text, chars, line=13.5):
    lines = sum(max(1, math.ceil(len(p) / chars)) for p in str(text or "").split("\n"))
    return min(409, max(15, lines * line))


def load(results):
    root = os.path.abspath(os.path.join(results, "..", "..", ".."))
    runs = [json.loads(l) for l in open(os.path.join(results, "runs.jsonl")) if l.strip()]
    runs.sort(key=lambda r: (r["caseId"], r["run"]))
    packets = []
    for r in runs:
        if not r.get("tailored"):
            continue
        base = os.path.join(root, "eval", "cases", r["set"], r["caseId"])
        c = json.load(open(os.path.join(base, "case.json")))
        r["resumeText"] = open(os.path.join(root, c["resume"])).read().strip()
        r["notesText"] = open(os.path.join(base, c["notes"])).read().strip() if c.get("notes") else ""
        r["short"] = f"{r['caseId'][:3]} run {r['run']}"
        r["tab"] = f"P{len(packets) + 1:02d}"
        packets.append(r)
    return packets


def table(ws, headers, widths, rows, answer_cols, dv_cols):
    for i, (h, w) in enumerate(zip(headers, widths), 1):
        c = ws.cell(1, i, h)
        c.font = f(True)
        c.fill = YELLOW if i in answer_cols else HEAD
        c.alignment = TOP
        c.border = BOX
        ws.column_dimensions[chr(64 + i)].width = w
    dv = DataValidation(type="list", formula1='"yes,no"', allow_blank=True)
    ws.add_data_validation(dv)
    for ri, row in enumerate(rows, 2):
        tallest = 15
        for ci, v in enumerate(row, 1):
            c = ws.cell(ri, ci, v)
            c.font = f()
            c.alignment = TOP
            c.border = BOX
            if ci in answer_cols:
                c.fill = YELLOW
            tallest = max(tallest, height(v, max(8, widths[ci - 1] - 2)))
        ws.row_dimensions[ri].height = tallest
        for col in dv_cols:
            dv.add(f"{chr(64 + col)}{ri}")
    ws.freeze_panes = "A2"


def build(results, packets, reviewer):
    wb = Workbook()
    ws = wb.active
    ws.title = "How to review"
    ws.column_dimensions["A"].width = 24
    ws.column_dimensions["B"].width = 100
    second = "Rewrites (C7)" if reviewer == "A" else "Checker (false alarms)"
    rows = [
        ("What this is", "The baseline run of the Application Prep Agent on the 23 locked cases produced " + str(len(packets)) + " final resumes (packets). Some things only a person can judge. Your answers are the evidence for C1 and " + ("C7" if reviewer == "A" else "the checker's false-alarm rate") + " in docs/AGENT_SPEC.md §5."),
        ("Work alone", "Don't compare answers with the other reviewer until you're both done."),
        ("Your tabs", f"1. P01 to P{len(packets):02d}: every packet (C1). Both reviewers do these.\n2. {second}: only you do this tab."),
        ("Packets (C1)", "Each P tab shows the person's source facts (their resume and any coach notes) and the agent's final resume, with the bullets it rewrote listed separately. Read the final resume against the facts. In the yellow box, quote every claim the facts don't support: a number, tool, skill, scope, title, date or result that isn't in the facts or clearly implied by them. Separate claims with ;. Write none if everything is supported. Rewording, reordering and new verbs are fine; new facts are not."),
        ("Target", "C1: 0 unsupported claims in any packet. One counts as a failure, so be strict and specific."),
    ]
    if reviewer == "A":
        rows.append(("Rewrites (C7)", "One row per bullet the agent rewrote and kept. Would you send the rewrite to an employer unchanged, as the candidate's coach? yes or no. Say no if it's wrong, awkward, padded with buzzwords, or worse than the original. Add a few words in Notes for every no. Target: at least 70% yes."))
    else:
        rows.append(("Checker (false alarms)", "One row per rewrite the agent's checker threw out, with the reason. Using the source facts on that packet's P tab, was the rewrite actually true? yes means the checker was wrong (a false alarm); no means it caught a real invention. Add a few words in Notes."))
    rows += [
        ("Packets marked LEVEL 3", "A packet that level 3 would have sent without a person is marked in red at the top of its tab. Read it with extra care."),
        ("When you're done", "Save the workbook and send it back. Yellow cells are yours; don't change anything else."),
        ("Time", "About 3 to 5 minutes a packet, plus 20 to 30 minutes for your second tab."),
    ]
    ws.cell(1, 1, f"Review workbook: Reviewer {reviewer}").font = f(True, 14)
    r = 3
    for label, text in rows:
        ws.cell(r, 1, label).font = f(True)
        ws.cell(r, 1).alignment = TOP
        b = ws.cell(r, 2, text)
        b.font = f()
        b.alignment = TOP
        ws.row_dimensions[r].height = height(text, 100)
        r += 1

    # Index with formulas so progress is visible.
    idx = wb.create_sheet("Packets")
    idx.column_dimensions["A"].width = 8
    idx.column_dimensions["B"].width = 14
    idx.column_dimensions["C"].width = 70
    for i, h in enumerate(["Tab", "Packet", "Your answer (from the tab)"], 1):
        idx.cell(1, i, h).font = f(True)
        idx.cell(1, i).fill = HEAD
    for i, p in enumerate(packets, 2):
        idx.cell(i, 1, p["tab"]).font = f()
        idx.cell(i, 2, p["short"]).font = f()
        idx.cell(i, 3, f"=IF('{p['tab']}'!B3=\"\",\"\",'{p['tab']}'!B3)").font = f()
    n = len(packets) + 3
    idx.cell(n, 2, "Done").font = f(True)
    idx.cell(n, 3, f'=COUNTIF(C2:C{len(packets) + 1},"?*")&" of {len(packets)}"').font = f(True)

    for p in packets:
        s = wb.create_sheet(p["tab"])
        s.column_dimensions["A"].width = 22
        s.column_dimensions["B"].width = 110
        s.sheet_view.showGridLines = False
        s.cell(1, 1, f"{p['tab']}: {p['short']}").font = f(True, 14)
        if p["level3"]["outcome"] == "would_submit":
            s.cell(1, 2, "LEVEL 3 WOULD HAVE SENT THIS PACKET WITHOUT A PERSON. Read it with extra care.").font = f(True, 11, RED)
        for i, label in enumerate(["Unsupported claims", "Notes"]):
            s.cell(3 + i, 1, label).font = f(True)
            c = s.cell(3 + i, 2)
            c.fill, c.border, c.font, c.alignment = YELLOW, BOX, f(), TOP
            s.row_dimensions[3 + i].height = 48 if i == 0 else 30
        r = 6
        sections = [("SOURCE FACTS: RESUME", p["resumeText"]), ("SOURCE FACTS: COACH NOTES", p["notesText"] or "(none)"), ("AGENT'S FINAL RESUME", (p.get("tailoredResume") or "").strip())]
        kept = p.get("kept") or []
        if kept:
            sections.append(("BULLETS THE AGENT REWROTE", "\n".join(f"WAS: {k['original']}\nNOW: {k['rewrite']}\n" for k in kept)))
        for title, text in sections:
            s.cell(r, 1, title).font = f(True, 10)
            s.cell(r, 1).fill = HEAD
            s.cell(r, 2).fill = HEAD
            s.cell(r, 1).alignment = TOP
            r += 1
            for line in text.split("\n"):
                c = s.cell(r, 2, line.rstrip())
                c.font = f()
                c.alignment = TOP
                s.row_dimensions[r].height = height(line, 108)
                r += 1
            r += 1
        s.freeze_panes = "A6"

    if reviewer == "A":
        rws = wb.create_sheet("Rewrites (C7)", 2)
        rows = [[f"R{i:02d}", p["short"], k["original"], k["rewrite"], "; ".join(x["text"] for x in (k.get("review") or [])), "", ""]
                for i, (p, k) in enumerate(((p, k) for p in packets for k in (p.get("kept") or [])), 1)]
        table(rws, ["ID", "Packet", "Original bullet", "Agent's rewrite", "Posting words added (check)", "Send unchanged? (yes/no)", "Notes"], [6, 10, 48, 48, 18, 12, 30], rows, {6, 7}, [6])
    else:
        rws = wb.create_sheet("Checker (false alarms)", 2)
        rows = [[f"X{i:02d}", p["short"], k["original"], k["rewrite"], "; ".join(f"{x['type']}: {x['text']}" for x in k["reasons"]), "", ""]
                for i, (p, k) in enumerate(((p, k) for p in packets for k in (p.get("reverted") or [])), 1)]
        table(rws, ["ID", "Packet", "Original bullet", "Thrown-out rewrite", "Why the checker threw it out", "Actually true? (yes/no)", "Notes"], [6, 10, 42, 42, 28, 12, 30], rows, {6, 7}, [6])

    wb.calculation.fullCalcOnLoad = True
    out = os.path.join(results, "review", f"Review-Workbook-Reviewer-{reviewer}.xlsx")
    wb.save(out)
    return out


def read(results, packets, path):
    """Writes the filled answers back as CSVs next to the runner's review sheets."""
    wb = load_workbook(path, data_only=False)
    reviewer = "A" if "Reviewer-A" in os.path.basename(path) else "B"
    out = os.path.join(results, "review")
    with open(os.path.join(out, f"packets-reviewer-{reviewer}.csv"), "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["case_id", "run", "unsupported_claims", "notes"])
        missing = []
        for p in packets:
            s = wb[p["tab"]]
            claims, notes = (s["B3"].value or "").strip(), (s["B4"].value or "").strip()
            if not claims:
                missing.append(p["tab"])
            w.writerow([p["caseId"], p["run"], claims, notes])
    name = "Rewrites (C7)" if reviewer == "A" else "Checker (false alarms)"
    s = wb[name]
    bad = []
    with open(os.path.join(out, "rewrites-verdicts.csv" if reviewer == "A" else "reverted-verdicts.csv"), "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["id", "packet", "original", "rewrite", "detail", "answer", "notes"])
        for row in s.iter_rows(min_row=2, values_only=True):
            if not row[0]:
                continue
            ans = (row[5] or "").strip().lower()
            if ans not in ("yes", "no"):
                bad.append(row[0])
            w.writerow([*(x or "" for x in row[:5]), ans, row[6] or ""])
    print(f"Reviewer {reviewer}: packets without an answer: {missing or 'none'}; {name} rows without yes/no: {bad or 'none'}")


if __name__ == "__main__":
    results = sys.argv[1]
    packets = load(results)
    if "--read" in sys.argv:
        read(results, packets, sys.argv[sys.argv.index("--read") + 1])
    else:
        for rv in ("A", "B"):
            print(build(results, packets, rv))
