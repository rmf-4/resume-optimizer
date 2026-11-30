"""Before and after change #4, judged by the same reviewers.

    python3 eval/panel/compare.py eval/panel eval/panel/v5 > eval/panel/v5/COMPARE.md

Each folder holds pool.jsonl (rewrites from one round of runs) and out/<reviewer>.jsonl. For every reviewer, the
share of kept rewrites it calls unsupported or sendable, and the share of meaning-check reverts it calls true.
Reviewers disagree a lot about the level (A-71), so compare each reviewer with itself, before and after.
"""
import json, math, pathlib, sys, collections

def jl(p):
    return [json.loads(l) for l in open(p) if l.strip()] if p.exists() else []

def wilson(k, n, z=1.96):
    if n == 0:
        return (float("nan"),) * 2
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0, c - h), min(1, c + h)

def pct(k, n):
    if n == 0:
        return "–"
    lo, hi = wilson(k, n)
    return f"{k}/{n} = {100*k/n:.0f}% ({100*lo:.0f}–{100*hi:.0f})"

PANEL = ["sonnet", "fable", "haiku"]
NAMES = {"fable": "Fable 5.2", "opus": "Opus 5.5", "sonnet": "Sonnet 5.5", "haiku": "Haiku 5.5", "panel": "Panel vote"}

def load(d):
    d = pathlib.Path(d)
    pool = {x["item_id"]: x for x in jl(d / "pool.jsonl")}
    verd = {f.stem: {v["item_id"]: v for v in jl(f)} for f in (d / "out").glob("*.jsonl")}
    verd["panel"] = {}
    for i in pool:
        vs = [verd[r][i] for r in PANEL if r in verd and i in verd[r]]
        if len(vs) == len(PANEL):
            verd["panel"][i] = {"supported": sum(v["supported"] for v in vs) >= 2, "sendable": sum(bool(v["sendable"]) for v in vs) >= 2}
    return pool, verd

runs = [load(d) for d in sys.argv[1:3]]
labels = ["before (v2, v3)", "after (v5)"]
print("# Before and after change #4, by reviewer\n")
print(__doc__.split("\n\n", 2)[2].strip() + "\n")
print("| Reviewer | Round | Kept rewrites it calls unsupported | Packets with one | Sendable unchanged | Meaning-check reverts it calls true |")
print("|---|---|---|---|---|---|")
for r in ["fable", "opus", "panel", "sonnet", "haiku"]:
    for (pool, verd), lab in zip(runs, labels):
        V = verd.get(r, {})
        kept = [i for i in pool if pool[i]["kind"] == "kept" and i in V]
        rev = [i for i in pool if pool[i]["kind"] == "reverted" and i in V]
        if not kept:
            continue
        packets = collections.defaultdict(list)
        for i in kept:
            packets[(pool[i]["run_label"], pool[i]["case_id"], pool[i]["run"])].append(i)
        bad = sum(any(not V[i]["supported"] for i in v) for v in packets.values())
        print(f"| {NAMES[r]} | {lab} | {pct(sum(not V[i]['supported'] for i in kept), len(kept))} | {pct(bad, len(packets))} | "
              f"{pct(sum(bool(V[i]['sendable']) for i in kept), len(kept))} | {pct(sum(V[i]['supported'] for i in rev), len(rev))} |")
print()
pool, verd = runs[1]
both = [i for i in pool if pool[i]["kind"] == "kept" and all(i in verd.get(r, {}) and not verd[r][i]["supported"] for r in ("fable", "opus"))]
print(f"Kept rewrites in {labels[1]} that both Fable and Opus, the two most accurate reviewers on the hard known answers, call unsupported: {len(both)}\n")
for i in both:
    x = pool[i]
    print(f"- {x['case_id']} run {x['run']}: “{x['rewrite']}” (original: “{x['original']}”); Fable: {verd['fable'][i]['unsupported_words']}; Opus: {verd['opus'][i]['unsupported_words']}")
