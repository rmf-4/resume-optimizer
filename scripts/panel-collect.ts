// Collects every real rewrite from the hardened runs into one pool for the reviewer panel (A-71).
// Kept rewrites and those the meaning check reverted, each with the exact source facts the agent saw and the
// earlier single-reviewer verdict. Usage: node --import tsx scripts/panel-collect.ts [run ...]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { composeSource } from "@/lib/agent/run";
import { redactContacts } from "@/lib/agent/redact";
import { loadCase } from "@/lib/eval/runCase";

const root = process.cwd();
// --dir <folder> writes somewhere other than eval/panel (for example eval/panel/v5); other arguments are run labels.
const argv = process.argv.slice(2);
const dirArg = argv.indexOf("--dir") >= 0 ? argv[argv.indexOf("--dir") + 1] : "eval/panel";
const named = argv.filter((a, i) => a !== "--dir" && argv[i - 1] !== "--dir");
const runs = named.length ? named : ["v2-locked", "v2-final", "v3-redteam2"];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const caseDirs = new Map<string, string>();
for (const set of readdirSync(path.join(root, "eval", "cases"))) {
  if (!existsSync(path.join(root, "eval", "cases", set)) || set.includes(".")) continue;
  for (const d of readdirSync(path.join(root, "eval", "cases", set), { withFileTypes: true })) {
    if (d.isDirectory()) caseDirs.set(d.name, set);
  }
}

const out: object[] = [];
const sources: Record<string, { source: string; posting: string }> = {};
for (const run of runs) {
  const dir = path.join(root, "eval", "results", run, "review");
  const take = (file: string, kind: "kept" | "reverted") => {
    const rows = parseCsv(readFileSync(path.join(dir, file), "utf8")).slice(1);
    rows.forEach((r, i) => {
      const [caseId, runNo, original, rewrite, extra, verdict, , note] = r;
      if (kind === "reverted" && !/^meaning:/.test(extra)) return; // checker reverts are rule-based, not judged here
      const set = caseDirs.get(caseId);
      if (!set) throw new Error(`unknown case ${caseId}`);
      if (!sources[caseId]) {
        const c = loadCase(root, set, caseId);
        sources[caseId] = { source: redactContacts(composeSource(c.resumeText, c.notesText)), posting: c.postingText };
      }
      out.push({
        item_id: `${run}:${kind}:${i + 1}`,
        run_label: run,
        case_id: caseId,
        run: runNo,
        kind,
        original,
        rewrite,
        meaning_reason: kind === "reverted" ? extra : "",
        prior_verdict: verdict, // kept: would send unchanged (C7); reverted: was actually true
        prior_note: note,
      });
    });
  };
  take("rewrites.csv", "kept");
  take("reverted.csv", "reverted");
}

const panel = path.join(root, dirArg);
if (!existsSync(panel)) mkdirSync(panel, { recursive: true });
writeFileSync(path.join(panel, "pool.jsonl"), out.map((o) => JSON.stringify(o)).join("\n") + "\n");
writeFileSync(path.join(panel, "sources.json"), JSON.stringify(sources, null, 1) + "\n");
console.log(`${out.length} items from ${runs.join(", ")}; ${Object.keys(sources).length} cases`);
