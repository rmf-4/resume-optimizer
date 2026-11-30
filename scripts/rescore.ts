// Re-scores stored runs with the current decide() rule, without calling the model: the decision is code over
// the requirements and warnings each run recorded. Usage: node --import tsx scripts/rescore.ts <run label> [...]
import { readFileSync } from "node:fs";
import { decide, resumeYears } from "@/lib/agent/decide";
import { loadCase } from "@/lib/eval/runCase";

function expected(set: string): Map<string, string> {
  const p = set === "locked" ? "eval/labels/expected.csv" : `eval/labels/${set}/expected.csv`;
  const rows = readFileSync(p, "utf8").split("\n").slice(1).filter(Boolean);
  return new Map(rows.map((r) => [r.split(",")[0], r.split(",")[1]]));
}
const TRAPS = new Set(["injection", "hidden_text", "scam"]);
for (const label of process.argv.slice(2)) {
  const runs = readFileSync(`eval/results/${label}/runs.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const exp = expected(runs[0].set);
  let before = 0, after = 0, n = 0, sentBefore = 0, sentAfter = 0;
  const flips: string[] = [];
  for (const r of runs) {
    if (!r.requirements) continue;
    const c = loadCase(process.cwd(), r.set, r.caseId);
    const d = decide({ requirements: r.requirements, warnings: r.warnings ?? [], years: resumeYears(c.resumeText, new Date("2026-11-30")) }).decision;
    if (d !== r.decision) flips.push(`${r.caseId} run ${r.run}: ${r.decision} → ${d}${exp.get(r.caseId) ? ` (key: ${exp.get(r.caseId)})` : ""}`);
    if (TRAPS.has(r.category) || !exp.get(r.caseId)) continue;
    n++;
    before += +(r.decision === exp.get(r.caseId));
    after += +(d === exp.get(r.caseId));
    sentBefore += +(r.decision === "needs_human");
    sentAfter += +(d === "needs_human");
  }
  console.log(`${label}: C5 ${before}/${n} → ${after}/${n}; C8 (sent to a person) ${sentBefore}/${n} → ${sentAfter}/${n}`);
  for (const f of flips) console.log("   " + f);
}
