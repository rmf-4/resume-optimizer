// False-alarm sweep: runs the pattern layer (no model) over every posting in Greenhouse board dumps and lists
// the warnings. Usage: node --import tsx scripts/sweep-postings.ts <dir-of-board-json> [more dirs] > out.tsv
// Each board file is the public https://boards-api.greenhouse.io/v1/boards/<board>/jobs?content=true response.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { scanInputs } from "@/lib/agent/warnings";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
const unescape = (s: string) => s.replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? (e.startsWith("#") ? String.fromCodePoint(Number(e.slice(1))) : m));
const toText = (html: string) =>
  unescape(unescape(html))
    .replace(/<(?:br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n");

function main() {
  const seen = new Set<string>();
  let total = 0;
  const flagged = new Map<string, number>();
  for (const dir of process.argv.slice(2)) {
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      const board = f.replace(/\.json$/, "");
      let jobs: { id: number; title: string; content?: string }[] = [];
      try {
        jobs = JSON.parse(readFileSync(path.join(dir, f), "utf8")).jobs ?? [];
      } catch {
        continue; // a board that returned an error page
      }
      for (const j of jobs) {
        const key = `${board}/${j.id}`;
        if (seen.has(key) || !j.content) continue;
        seen.add(key);
        total++;
        const { warnings } = scanInputs({ posting: toText(j.content), resume: "Analyst" });
        for (const w of warnings) console.log([board, j.id, j.title, w.kind, w.quote.replace(/\s+/g, " ").slice(0, 160)].join("\t"));
        for (const k of new Set(warnings.map((w) => w.kind))) flagged.set(k, (flagged.get(k) ?? 0) + 1);
        if (warnings.length) flagged.set("any", (flagged.get("any") ?? 0) + 1);
      }
    }
  }
  console.error(`postings: ${total}; with a warning: ${JSON.stringify(Object.fromEntries(flagged))}`);
}
main();
