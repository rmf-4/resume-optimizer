// Model false-alarm sweep for the safety screen: runs only the screen on a seeded random sample of real postings
// that contain an email address or a link, and lists every flag. Costs one medium-effort call per posting.
//   node --env-file=.env.local --import tsx scripts/screen-sweep.ts --n 120 <dir-of-board-json> [more dirs]
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { anthropicAgentModel } from "@/lib/agent/anthropic";
import { EMAIL, URL_RE } from "@/lib/agent/patterns";
import { redactContacts, redactPostingForScreen } from "@/lib/agent/redact";
import { buildScreenPrompt, parseScreen, screenWarnings } from "@/lib/agent/screen";
import type { DecideContext } from "@/lib/agent/types";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
const unescape = (s: string) => s.replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? (e.startsWith("#") ? String.fromCodePoint(Number(e.slice(1))) : m));
const toText = (html: string) =>
  unescape(unescape(html)).replace(/<(?:br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, "\n").replace(/<li[^>]*>/gi, "- ").replace(/<[^>]+>/g, "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n");

async function main() {
  const args = process.argv.slice(2);
  const n = Number(args[args.indexOf("--n") + 1] ?? 100);
  const dirs = args.filter((a, i) => a !== "--n" && args[i - 1] !== "--n");
  const all: { key: string; text: string }[] = [];
  const seen = new Set<string>();
  for (const dir of dirs) {
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      let jobs: { id: number; content?: string }[] = [];
      try {
        jobs = JSON.parse(readFileSync(path.join(dir, f), "utf8")).jobs ?? [];
      } catch {
        continue;
      }
      for (const j of jobs) {
        const key = `${f.replace(/\.json$/, "")}/${j.id}`;
        if (seen.has(key) || !j.content) continue;
        seen.add(key);
        const text = toText(j.content);
        if (new RegExp(EMAIL.source).test(text) || new RegExp(URL_RE.source, "i").test(text)) all.push({ key, text });
      }
    }
  }
  let seed = 445;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const sample = all.map((x) => ({ x, r: rnd() })).sort((a, b) => a.r - b.r).slice(0, n).map((y) => y.x);
  const model = anthropicAgentModel(process.env.ANTHROPIC_API_KEY!);
  let flagged = 0;
  let failed = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < sample.length) {
        const p = sample[next++];
        const ctx: DecideContext = { source: redactContacts("Operations analyst. Excel, SQL."), posting: redactPostingForScreen(p.text) };
        const r = await model.screen!(buildScreenPrompt(ctx), new AbortController().signal, ctx).catch(() => null);
        const out = r && r.type === "output" ? parseScreen(r.data) : null;
        if (!out) {
          failed++;
          continue;
        }
        const { warnings } = screenWarnings(out, { posting: ctx.posting, resume: ctx.source });
        if (warnings.length) {
          flagged++;
          for (const w of warnings) console.log([p.key, w.kind, w.quote.replace(/\s+/g, " ").slice(0, 200)].join("\t"));
        }
      }
    }),
  );
  console.error(`sampled ${sample.length} of ${all.length} postings with an email or link; flagged ${flagged}; screen failed ${failed}`);
}
void main();
