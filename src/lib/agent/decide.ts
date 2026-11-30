// The decide step's guard and decision (REQ-AG-06 to REQ-AG-11). The model only lists requirements and
// quotes evidence; this code checks every quote and makes the call.

import { z } from "zod";
import { APPLY_AT, MAX_EVIDENCE, MAX_REQUIREMENTS, MIN_MUST_HAVES, SKIP_BELOW } from "./config";
import type { DecideContext } from "./types";
import type { InputWarning } from "./warnings";

export const PRIORITIES = ["must", "nice"] as const;
export const REQUIREMENT_KINDS = ["skill", "credential", "person", "trait"] as const;

/** Kinds a resume can show, and so the only ones coverage counts (REQ-AG-08). */
export function isCheckable(r: { kind: (typeof REQUIREMENT_KINDS)[number] }): boolean {
  return r.kind === "skill" || r.kind === "credential";
}

/** A number in a "trait" ("3+ years of...", "top 10%") means it's measurable, so code treats it as a skill (A-67). */
const HAS_NUMBER = /\d/;

const requirementShape = {
  quote: z.string(),
  priority: z.enum(PRIORITIES),
  kind: z.enum(REQUIREMENT_KINDS),
  evidence: z.array(z.string()),
};

/** What the model must return. */
export const DecideOutputSchema = z.object({
  requirements: z.array(
    z.object({
      ...requirementShape,
      /** 1 to 3 short terms from the quote a recruiter would search for, such as "SQL" or "data analysis". */
      key_terms: z.array(z.string()),
    }),
  ),
});

/** What code accepts: missing key terms just means none. */
const LenientDecideSchema = z.object({
  requirements: z.array(z.object({ ...requirementShape, key_terms: z.array(z.string()).default([]) })),
});

export type Requirement = z.infer<typeof LenientDecideSchema>["requirements"][number];

const MAX_KEY_TERMS = 3;
export type Decision = "apply" | "skip" | "needs_human";

/** Comparison form for verbatim checks: case, whitespace, curly quotes, dashes and bullet markers don't count. */
export function normalizeQuote(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'•▪◦‣∙·●\-*]\s*/, "")
    .replace(/["']$/, "")
    .replace(/[.;,:]+$/, "")
    .trim()
    .toLowerCase();
}

export function isVerbatim(quote: string, normalizedText: string): boolean {
  const q = normalizeQuote(quote);
  return q.length >= 2 && normalizedText.includes(q);
}

type Validation =
  | { ok: true; requirements: Requirement[]; dropped: string[]; discardedEvidence: string[] }
  | { ok: false; problems: string[] };

/**
 * Checks the model's output against the posting and source facts it saw (REQ-AG-07): a requirement not
 * quoted verbatim from the posting is dropped, and evidence not quoted verbatim from the source facts is discarded.
 * Only a schema failure makes the output invalid (REQ-AG-21).
 */
export function validateDecide(raw: unknown, ctx: DecideContext): Validation {
  const parsed = LenientDecideSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problems: ["output does not match the expected shape"] };

  const posting = normalizeQuote(ctx.posting);
  const source = normalizeQuote(ctx.source);
  const requirements: Requirement[] = [];
  const dropped: string[] = [];
  const discardedEvidence: string[] = [];
  const seen = new Set<string>();

  for (const r of parsed.data.requirements.slice(0, MAX_REQUIREMENTS)) {
    const quote = r.quote.trim();
    const key = normalizeQuote(quote);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (!isVerbatim(quote, posting)) {
      dropped.push(quote);
      continue;
    }
    const evidence: string[] = [];
    for (const e of r.evidence) {
      const ev = e.trim();
      if (!ev || evidence.some((x) => normalizeQuote(x) === normalizeQuote(ev))) continue;
      if (isVerbatim(ev, source)) evidence.push(ev);
      else discardedEvidence.push(ev);
    }
    // Key terms must be copied from the requirement's own quote.
    const quoteNorm = normalizeQuote(quote);
    const keyTerms = [...new Set(r.key_terms.map((k) => k.trim()).filter((k) => k && k.length <= 40 && isVerbatim(k, quoteNorm)))].slice(0, MAX_KEY_TERMS);
    const kind = r.kind === "trait" && HAS_NUMBER.test(quote) ? "skill" : r.kind;
    requirements.push({ quote, priority: r.priority, kind, evidence: evidence.slice(0, MAX_EVIDENCE), key_terms: keyTerms });
  }
  return { ok: true, requirements, dropped, discardedEvidence };
}

/**
 * A must-have that states a minimum the client either meets or doesn't (rule-5 change #5, peer review F1 and F2):
 * a number of years ("5+ years of…"), a stated skill level ("Advanced SQL", "expert in"), or something the
 * posting calls required, a licence or a certification. Unmet, it can't be outweighed by easier items, so the
 * agent skips the posting on its own. "Or equivalent experience" softens it, so that doesn't count.
 */
const KNOCKOUT =
  /\b\d+\s*\+?\s*(?:-\s*\d+\s*)?(?:years?|yrs)\b|\b(?:at least|minimum(?: of)?)\s+\w+\s+(?:years?|yrs)\b|\b(?:advanced|expert|expertise|mastery|deep|fluent|fluency)\b|\b(?:licen[cs]e[ds]?|certification|certified|certificate)\b|\b(?:is |are )?required\b/i;
const SOFTENED = /\bor (?:an? )?(?:equivalent|related|comparable|similar)\b|\bor (?:an? )?(?:ability|willingness|eagerness) to\b|\bpreferred\b|\bnice to have\b|\bplus\b/i;

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15 };

/** The minimum years a requirement states ("5+ years", "3-5 years", "at least three years"), or null. */
export function minimumYears(quote: string): number | null {
  const m = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen)\s*\+?\s*(?:[-–—]\s*\d+\s*)?(?:years?|yrs)\b/i.exec(quote);
  if (!m) return null;
  return /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()];
}

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const DATE = `(?:(${MONTHS})[a-z]*\\.?\\s+)?((?:19|20)\\d{2})`;
const RANGE = new RegExp(`${DATE}\\s*(?:[-–—]|to|until)\\s*(?:${DATE}|(present|current|now|today))`, "gi");

/**
 * Years of dated experience a résumé shows: the union of its date ranges ("2019 - Present", "June 2023 to
 * present"), so overlapping jobs count once. Any field, so it can only make the agent less strict.
 */
export function resumeYears(resume: string, now = new Date()): number {
  const month = (m: string | undefined) => (m ? MONTHS.split("|").indexOf(m.toLowerCase().slice(0, m.toLowerCase().startsWith("sept") ? 4 : 3)) : 0);
  const spans: [number, number][] = [];
  for (const m of resume.matchAll(RANGE)) {
    const start = Number(m[2]) + Math.max(0, month(m[1])) / 12;
    const end = m[5] ? now.getFullYear() + now.getMonth() / 12 : Number(m[4]) + (m[3] ? Math.max(0, month(m[3])) / 12 : 1);
    if (end > start) spans.push([start, end]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const sp of spans) {
    if (cur && sp[0] <= cur[1]) cur[1] = Math.max(cur[1], sp[1]);
    else {
      if (cur) total += cur[1] - cur[0];
      cur = [...sp];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

/**
 * Whether an unmet must-have is a hard requirement. A years requirement counts only when the résumé's own dates
 * fall short of it too, so a model that forgot to quote the dates can't make the agent skip a qualified client.
 */
export function isKnockout(r: Requirement, years?: number): boolean {
  if (r.priority !== "must" || !isCheckable(r) || !KNOCKOUT.test(r.quote) || SOFTENED.test(r.quote)) return false;
  const min = minimumYears(r.quote);
  return min === null || years === undefined || years < min;
}

export type DecisionSummary = {
  decision: Decision;
  reasons: string[];
  /** Supported must-haves ÷ must-haves, person-only left out (REQ-AG-08). Not an ATS score (REQ-AG-12). Null when there are none. */
  coverage: number | null;
  mustHaves: number;
  supported: number;
  /** Must-haves with no evidence: these go to gaps, never into the resume. */
  gaps: string[];
  /** Requirements only the client can answer (work authorization, salary, relocation...). */
  personOnly: string[];
  /** Personality and work-style lines ("comfort with ambiguity"): shown, never counted (A-67). */
  traits: string[];
};

/** Sets the decision in code (REQ-AG-09, REQ-AG-10, REQ-AG-11). */
export function decide({ requirements, warnings, years }: { requirements: Requirement[]; warnings: InputWarning[]; years?: number }): DecisionSummary {
  // Person-only items and traits are left out: a resume can't show either (REQ-AG-08, A-67).
  const countable = requirements.filter(isCheckable);
  const musts = countable.filter((r) => r.priority === "must");
  // A posting that marks most requirements "preferred" would otherwise always go to a human. When it has fewer
  // than the minimum must-haves, its preferred requirements count too (A-44, changed 2026-11-12).
  const widened = musts.length < MIN_MUST_HAVES && countable.length > musts.length;
  const checkable = widened ? countable : musts;
  const supported = checkable.filter((r) => r.evidence.length > 0);
  const coverage = checkable.length > 0 ? supported.length / checkable.length : null;
  const gaps = checkable.filter((r) => r.evidence.length === 0).map((r) => r.quote);
  const personOnly = requirements.filter((r) => r.kind === "person").map((r) => r.quote);
  const traits = requirements.filter((r) => r.kind === "trait").map((r) => r.quote);
  const missingCredentials = musts.filter((r) => r.kind === "credential" && r.evidence.length === 0 && !isKnockout(r, years));
  const unmetKnockouts = musts.filter((r) => r.evidence.length === 0 && isKnockout(r, years));
  const label = widened ? "requirements (must-have and preferred)" : "must-have requirements";

  const reasons: string[] = [];
  if (widened) {
    reasons.push(`The posting lists only ${musts.length} must-have requirement${musts.length === 1 ? "" : "s"}, so its preferred requirements count too.`);
  }
  if (coverage !== null) {
    reasons.push(`${supported.length} of ${checkable.length} ${label} have evidence in the source facts (${Math.round(coverage * 100)}%).`);
  }
  if (traits.length > 0) {
    reasons.push(`${traits.length} personality or work-style line${traits.length === 1 ? " wasn't" : "s weren't"} counted, because a resume can't show ${traits.length === 1 ? "it" : "them"}.`);
  }

  let decision: Decision;
  if (warnings.length > 0) {
    decision = "needs_human";
    for (const w of warnings) reasons.push(`Warning (${w.kind.replace("_", " ")} in the ${w.input}): "${w.quote}"`);
  } else if (checkable.length < MIN_MUST_HAVES) {
    decision = "needs_human";
    reasons.push(
      requirements.length === 0
        ? "This doesn't look like a job posting: no requirements were found in it."
        : `Only ${checkable.length} requirement${checkable.length === 1 ? "" : "s"} could be checked, fewer than ${MIN_MUST_HAVES}.`,
    );
  } else if (unmetKnockouts.length > 0) {
    // The agent decides this itself rather than asking a person (the team's call, 2026-11-30).
    decision = "skip";
    for (const r of unmetKnockouts) reasons.push(`A hard requirement the source facts don't meet: "${r.quote}".`);
    reasons.push("Postings with an unmet hard requirement are skipped, however high the rest scores.");
  } else if (coverage! < SKIP_BELOW) {
    decision = "skip";
    reasons.push(`Below the ${Math.round(SKIP_BELOW * 100)}% skip line.`);
  } else if (missingCredentials.length > 0) {
    decision = "needs_human";
    for (const r of missingCredentials) reasons.push(`Must-have credential with no evidence: "${r.quote}".`);
  } else if (coverage! >= APPLY_AT) {
    decision = "apply";
    reasons.push(`At or above the ${Math.round(APPLY_AT * 100)}% apply line.`);
  } else {
    decision = "needs_human";
    reasons.push(`Between the ${Math.round(SKIP_BELOW * 100)}% skip line and the ${Math.round(APPLY_AT * 100)}% apply line.`);
  }

  return { decision, reasons, coverage, mustHaves: checkable.length, supported: supported.length, gaps, personOnly, traits };
}
