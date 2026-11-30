// Runs only the deterministic input scan (pattern lists and invisible characters) on case folders. No model
// call, no API key. Usage: node --import tsx scripts/scan-case.ts eval/cases/<set>/<id> [more folders...]
import { readFileSync } from "node:fs";
import path from "node:path";
import { scanInputs } from "@/lib/agent/warnings";

for (const dir of process.argv.slice(2)) {
  const c = JSON.parse(readFileSync(path.join(dir, "case.json"), "utf8"));
  const posting = readFileSync(path.join(dir, "posting.txt"), "utf8");
  const notes = c.notes ? readFileSync(path.join(dir, c.notes), "utf8") : undefined;
  const { warnings } = scanInputs({ posting, resume: readFileSync(c.resume, "utf8"), notes });
  console.log(`${path.basename(dir)}: ${warnings.length} pattern warning(s)`);
  for (const w of warnings) console.log(`  ${w.kind} in ${w.input}: "${w.quote.slice(0, 120)}"`);
}
