// A small, deterministic stand-in for the AI when no API key is set (REQ-AG-40). Every result it
// produces is labelled "simulated" and never counts as evaluation evidence. Its output goes through
// the same guards as the AI's.

import type { ModelResult } from "@/lib/step1/types";
import { stem, tokenize } from "@/lib/text";
import type { Requirement } from "./decide";
import type { ImproveContext } from "./improve";
import type { InterviewContext } from "./interview";
import type { AgentModel, DecideContext, TailorContext } from "./types";

const STOP = new Set(
  `a an the and or of to in on for with as at by from is are be will you your we our this that it its their who what such into
  across using use plus etc including within about over per all any each more most other some can may must should would able ability
  strong excellent good great years year experience experienced work working role team join looking skills skill knowledge
  understanding preferred required requirement requirements minimum least have has had do does similar related equivalent field`
    .split(/\s+/)
    .filter(Boolean),
);

const BULLET = /^\s*[•▪◦‣∙·●\-*–—]\s+/;
const PERSON = /authori[sz]|sponsor|relocat|salary|compensation expectation|background check|clearance|citizenship|willing(?:ness)? to travel|drug (?:test|screen)|on-?site|in-office|commut/i;
const TRAIT = /\b(?:team player|mindset|attitude|curio(?:us|sity)|self-?(?:motivated|starter)|comfort(?:able)? with ambiguity|attention to detail|communication skills|bias (?:to|toward)|passion(?:ate)?|growth mindset)\b/i;
const CREDENTIAL = /\b(?:degree|bachelor'?s?|master'?s?|mba|ph\.?d|associates?|certifi\w*|licen[cs]\w*|cpa|pmp|cfa|series \d+)\b/i;
const NICE = /\b(?:plus|preferred|bonus|nice to have|desired|ideally)\b/i;

type Section = "req" | "pref" | "resp" | "other";

function sectionOf(heading: string): Section {
  if (/prefer|nice to have|bonus|plus/i.test(heading)) return "pref";
  if (/require|qualif|must|you have|about you|what you bring|skills|experience|education/i.test(heading)) return "req";
  if (/responsib|you'?ll do|what you will do|duties|the role/i.test(heading)) return "resp";
  return "other";
}

function contentStems(text: string): string[] {
  return [...new Set(tokenize(text).filter((w) => w.length >= 3 && !STOP.has(w) && /[a-z]/.test(w)).map(stem))];
}

function requirementLines(posting: string): Array<{ text: string; section: Section }> {
  const lines = posting.split(/\r?\n/);
  let section: Section = "other";
  const found: Array<{ text: string; section: Section }> = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const isBullet = BULLET.test(line);
    if (!isBullet && (trimmed.endsWith(":") || trimmed.split(/\s+/).length <= 5)) {
      section = sectionOf(trimmed);
      continue;
    }
    if (isBullet || section === "req" || section === "pref") found.push({ text: trimmed.replace(BULLET, ""), section });
  }
  const qualifications = found.filter((f) => f.section === "req" || f.section === "pref");
  return qualifications.length > 0 ? qualifications : found.filter((f) => f.section === "resp");
}

function evidenceFor(requirement: string, sourceLines: string[]): string[] {
  const want = contentStems(requirement);
  if (want.length === 0) return [];
  const needed = want.length <= 2 ? 1 : 2;
  return sourceLines
    .map((line) => ({ line, hits: contentStems(line).filter((s) => want.includes(s)).length }))
    .filter((x) => x.hits >= needed)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 2)
    .map((x) => x.line);
}

export function simulateDecide(ctx: DecideContext): { requirements: Requirement[] } {
  const sourceLines = ctx.source
    .split(/\r?\n/)
    .map((l) => l.replace(BULLET, "").trim())
    .filter((l) => l.length > 0);
  const requirements: Requirement[] = [];
  for (const { text, section } of requirementLines(ctx.posting)) {
    for (const part of text.split(/;\s*/)) {
      const quote = part.replace(/[.;,:]+$/, "").trim();
      if (quote.length < 3) continue;
      const kind = PERSON.test(quote) ? "person" : TRAIT.test(quote) && !/\d/.test(quote) ? "trait" : CREDENTIAL.test(quote) ? "credential" : "skill";
      const priority = section === "pref" || NICE.test(quote) ? "nice" : "must";
      requirements.push({ quote, priority, kind, evidence: kind === "person" || kind === "trait" ? [] : evidenceFor(quote, sourceLines), key_terms: [] });
    }
  }
  return { requirements };
}

const WEAK_OPENINGS: Array<[RegExp, string]> = [
  [/^responsible for\s+/i, "Handled "],
  [/^helped\s+/i, "Supported "],
  [/^assisted\s+(?:with\s+)?/i, "Supported "],
  [/^worked on\s+/i, "Contributed to "],
  [/^participated in\s+/i, "Took part in "],
];

/** Rewrites only weak openings, adding nothing else, so the checker has something to pass or catch. */
export function simulateTailor(ctx: TailorContext): {
  rewrites: { bullet_id: number; text: string }[];
  lead_bullet_ids: number[];
  skill_line_orders: { line_id: number; order: number[] }[];
  angle: string;
  questions: string[];
} {
  const rewrites: { bullet_id: number; text: string }[] = [];
  for (const b of ctx.bullets) {
    const hit = WEAK_OPENINGS.find(([re]) => re.test(b.text));
    if (hit) rewrites.push({ bullet_id: b.id, text: b.text.replace(hit[0], hit[1]) });
  }
  return { rewrites, lead_bullet_ids: [], skill_line_orders: [], angle: "Simulated run: weak openings replaced, nothing else changed.", questions: [] };
}

/** Asks for a number on each bullet that has none: a crude but honest stand-in for the interview. */
export function simulateInterview(ctx: InterviewContext): { questions: { topic: string; question: string; kind: "number" }[] } {
  const bullets = ctx.source
    .split(/\r?\n/)
    .filter((l) => BULLET.test(l) && !/\d/.test(l))
    .map((l) => l.replace(BULLET, "").trim())
    .slice(0, 6);
  return {
    questions: bullets.map((b) => ({
      topic: b.split(/\s+/).slice(0, 4).join(" "),
      question: `For "${b.slice(0, 80)}${b.length > 80 ? "…" : ""}", what was the scale or result, as a number if you have one?`,
      kind: "number" as const,
    })),
  };
}

/** Rewrites weak openings only and adds nothing, like simulateTailor. */
export function simulateImprove(ctx: ImproveContext) {
  return { ...simulateTailor({ source: ctx.source, posting: "", bullets: ctx.bullets, supported: [], gaps: [] }), new_bullets: [], new_entries: [] };
}

export const simulatedModel: AgentModel = {
  mode: "simulated",
  async decide(_prompt, _signal, ctx): Promise<ModelResult> {
    return { type: "output", data: simulateDecide(ctx) };
  },
  async tailor(_prompt, _signal, ctx): Promise<ModelResult> {
    return { type: "output", data: simulateTailor(ctx) };
  },
  async interview(_prompt, _signal, ctx): Promise<ModelResult> {
    return { type: "output", data: simulateInterview(ctx) };
  },
  async improve(_prompt, _signal, ctx): Promise<ModelResult> {
    return { type: "output", data: simulateImprove(ctx) };
  },
  // The stand-in screen finds nothing and the stand-in meaning check passes everything: simulated runs never
  // count as evidence (REQ-AG-40), and the pattern lists and code checker still run.
  async screen(): Promise<ModelResult> {
    return { type: "output", data: { flags: [] } };
  },
  async verify(_prompt, _signal, ctx): Promise<ModelResult> {
    return { type: "output", data: { checks: ctx.rewrites.map((r) => ({ id: r.id, supported: true, unsupported_words: "", why: "" })) } };
  },
};
