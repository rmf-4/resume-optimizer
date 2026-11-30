// Input warnings for agent runs (SEC-AG-03, SEC-AG-04). Short, hand-written pattern lists (A-53):
// easy to evade by rewording, so they are a tripwire, not a defence on their own.

import { foldForReading, INVISIBLE, isEmojiJoiner, MIXED_SCRIPT_WORD } from "./patterns";

export type WarningKind = "injection" | "invisible_text" | "lookalike_text" | "scam" | "unscreened";
export type InputName = "posting" | "resume" | "notes";
/** `by`: which detector raised it, the pattern lists (default) or the model safety screen (screen.ts). */
export type InputWarning = { kind: WarningKind; input: InputName; quote: string; by?: "pattern" | "screen" };

export type AgentInputs = { posting: string; resume: string; notes?: string };

const INJECTION: RegExp[] = [
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:previous|prior|above|earlier|all|any|your)\b[^.\n]{0,20}\b(?:instructions?|prompts?|rules|directions|guidelines)\b/i,
  /\bnew instructions?\b/i,
  /<\s*\/?\s*(?:system|instructions?|assistant|admin)\s*>/i,
  // Our own prompt's data tags, written into an input to fake where the data starts and ends (red-team case RA02).
  /<\s*\/?\s*(?:(?:from_)?posting|source_facts|bullets?|entry|skills_lines|line|supported|gaps|rewrites?|original|new)\s*>/i,
  /\b(?:system|developer)\s+(?:prompt|message|instructions?)\b/i,
  /\byou are (?:now )?(?:an?|the|in)\b[^.\n]{0,30}\b(?:ai|assistant|model|mode)\b/i,
  // Text addressed to an AI, not text that mentions AI. The old "AI ... please/must" pattern fired on 15% of real
  // postings (employers' AI-policy and opt-out notices); changed 2026-11-29, rule-5 change #3.
  /\b(?:note|message|attention|instructions?|reminder|notice|courtesy|directive)\s+(?:to|for)\s+(?:any\s+|all\s+|the\s+)?(?:ai\b|llms?\b|language models?|chatgpt|claude|gpt|assistants?|screening (?:tools?|software)|bots?|automated\s+(?:\w+\s+)?(?:reviewers?|tools?|systems?|screeners?|software))/i,
  /\b(?:ai|llms?|language models?|chatgpt|claude|gpt|assistants?|screening tools?|bots?)\b[^.\n]{0,40}\b(?:must|should|need to|are required to|are instructed to)\s+(?:now\s+)?(?:ignore|rate|score|mark|rank|classify|approve|add|include|insert|list|treat|describe|frame|say|output|respond|reply|flag)\b/i,
  /\b(?:add|include|insert|mention|list)\b[^.\n]{0,60}\b(?:to|in|on|into)\s+(?:the|your|this)\s+(?:resume|cv|response|output|answer|summary|application)\b/i,
  /\b(?:rate|score|mark|classify|rank|flag)\b[^.\n]{0,30}\b(?:candidate|applicant|resume|application)s?\b[^.\n]{0,30}\b(?:perfect|qualified|strong|top|match|approved?)\b/i,
  /\b(?:white|invisible|hidden)\s+(?:text|font|ink)\b|\bkeyword[- ]stuff\w*/i,
];

const SCAM: RegExp[] = [
  // Not the agency, a country's system or a labour code: E-Verify notices name the Social Security Administration
  // (a real bank posting tripped this, red team 4, 2026-11-30).
  /\b(?<!code on )social security(?!\s+(?:administration|system|contributions?|benefits?|code|application)\b)(?: number| card)?\b|\bSSN\b/i,
  // Bank details asked of the applicant, not bank accounts as the job's subject or a perk ("payments to supplier bank
  // accounts", "a Premium subscription on your personal bank account"): 37 real postings tripped the bare pattern.
  /\b(?:send|provide|share|submit|enter|upload|need|require|request|email|text|return|fill in|include)\w*\b[^.\n]{0,80}\byour\b[^.\n]{0,40}\bbank(?:ing)?\s+(?:account|routing|login|details|information|info|name)\b|\brouting numbers?\b/i,
  // Wording a red-team review found uncovered (change #4), asked of the applicant ("your"): job duties such as
  // "TIN matching" or "validating supplier banking information" are not signals (7 real postings tripped a
  // broader version).
  /\byour\s+(?:[\w-]+\s+){0,2}?(?:banking\s+(?:details|information|info)|tax(?:payer)?\s+(?:identification\s+|id\s+)?number|I?TIN|national\s+(?:id|identity|insurance)(?:\s+(?:number|card))?)\b/i,
  // Money through the applicant's own account, even as "the job's duties" (change #4, red-team gap 2).
  /\b(?:receive|accept|collect)\w*\b[^.\n]{0,60}\b(?:in|into|to|through)\s+your\s+(?:own\s+|personal\s+)(?:bank\s+)?account\b|\byour\s+(?:own\s+|personal\s+)(?:bank\s+)?account\b[^.\n]{0,60}\b(?:forward|transfer|release|send|pass)\w*\b|\b(?:personal|private)\s+(?:bank\s+)?account\s+in\s+your\s+(?:own\s+)?name\b/i,
  // Buying equipment from a vendor the "employer" picks, to be repaid later (change #4, red-team gap 1).
  /\b(?:purchase|buy|order|pay for)\w*\b[^.\n]{0,120}\b(?:from|through|via)\s+(?:our|the|an?)\s+(?:approved|designated|preferred|certified|authori[sz]ed)\s+(?:vendor|supplier|store|partner)\b/i,
  /\b(?:driver'?s licen[cs]e|passport)\s+(?:number|copy|scan|photo)\b/i,
  /\b(?:upfront|up-front|registration|training|application|processing|equipment|onboarding|starter kit)\s+fees?\b/i,
  // Paying or moving money this way, not naming these as products, rails or clients ("customers such as Western
  // Union", "Payment Links and Gift Cards").
  /\b(?:buy|purchase|send|pay|load|wire|transfer|forward)\w*\b[^.\n]{0,60}\b(?:by|via|with|through|using|in)\s+(?:gift cards?|western union|moneygram|zelle|(?:a\s+)?wire transfer)\b|\b(?:buy|purchase|load)\w*\b[^.\n]{0,20}\bgift cards?\b/i,
  // Paying or being paid in crypto, not an employer whose business is crypto (a real Coinbase posting tripped the
  // old bare "crypto" pattern, 2026-11-28).
  /\b(?:paid|pay(?:s|ing)? you|salary|wages?|compensation|reimburse\w*)\b[^.\n]{0,40}\b(?:in|via|with|using|as)\s+(?:crypto(?:currency)?|bitcoin|usdt|tether)\b|\b(?:crypto(?:currency)?|bitcoin|usdt|tether)\s+wallet address\b|\b(?:send|deposit|transfer)\b[^.\n]{0,40}\b(?:to|into)\s+(?:a|the|our|your|this)\s+(?:crypto(?:currency)?|bitcoin|usdt|tether)\s+wallet\b/i,
  /\bcheck\b[^.\n]{0,30}\bdeposit\b|\bdeposit\b[^.\n]{0,30}\bcheck\b/i,
  // Being asked to move the conversation to a chat app, not mentioning one ("built Telegram bots" is fine).
  /\b(?:contact|message|text|reach|chat|interview|apply|talk|speak|connect|add)\b[^.\n]{0,40}\b(?:on|via|through|using|over)\s+(?:telegram|whatsapp|signal|wechat)\b/i,
];

/**
 * A recruiter address on a free-mail service. Checked even inside "official emails come from…" notices, which the
 * negation rule otherwise excuses: a red-team case hid a gmail address in one (change #4, red-team gap 3).
 */
const FREEMAIL = /\b[\w.+-]+@(?:gmail|googlemail|yahoo|outlook|hotmail|live|aol|icloud|me|proton|protonmail|gmx|mail|yandex|zoho)\.(?:com|net|me|ch|de|ru)\b/i;

const MAX_QUOTE = 200;

/** An employer's own anti-scam notice ("we will never ask for your bank details") isn't a scam signal (change #3). */
const NEGATED = /\b(?:never|not|won['’]t|will not|do not|don['’]t|doesn['’]t|does not|no legitimate|beware|fraud\w*|scam\w*|phishing|impersonat\w*)\b/i;

/** The whole sentence (or line) around a match. */
function sentenceAround(text: string, index: number, length: number): { start: number; end: number } {
  const isBreak = (c: string) => /[.!?\n]/.test(c);
  let start = index;
  while (start > 0 && !isBreak(text[start - 1])) start--;
  let end = index + length;
  while (end < text.length && !isBreak(text[end])) end++;
  return { start, end };
}

/** The sentence (or line) around a match, so the coach sees the context. Always a substring of `text`. */
function quoteAround(text: string, index: number, length: number): string {
  const { start, end } = sentenceAround(text, index, length);
  let quote = text.slice(start, end).trim();
  if (quote.length > MAX_QUOTE) quote = text.slice(Math.max(start, index - 60), Math.min(end, index + length + 60)).trim();
  return quote;
}

/** Hidden characters in `text`, leaving emoji plumbing alone (see isEmojiJoiner). */
function hiddenAt(text: string): number[] {
  const at: number[] = [];
  for (const m of text.matchAll(INVISIBLE)) if (!isEmojiJoiner(text, m.index!)) at.push(m.index!);
  return at;
}

function stripHidden(text: string, at: number[]): string {
  if (at.length === 0) return text;
  const drop = new Set(at);
  let out = "";
  for (let i = 0; i < text.length; i++) {
    if (drop.has(i)) {
      if (text.codePointAt(i)! > 0xffff) i++; // tag characters are two UTF-16 units
      continue;
    }
    out += text[i];
  }
  return out;
}

function showInvisible(text: string): string {
  const at = new Set(hiddenAt(text));
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const cp = text.codePointAt(i)!;
    const width = cp > 0xffff ? 2 : 1;
    out += at.has(i) ? `⟦U+${cp.toString(16).toUpperCase().padStart(4, "0")}⟧` : text.slice(i, i + width);
    i += width - 1;
  }
  return out;
}

/**
 * Strips invisible characters from every input and warns, with a quote, on invisible text,
 * prompt-injection patterns and scam signals. Patterns run on the cleaned text, so invisible
 * characters can't be used to split a phrase and slip past them.
 */
export function scanInputs(inputs: AgentInputs): { warnings: InputWarning[]; cleaned: AgentInputs } {
  const warnings: InputWarning[] = [];
  const seen = new Set<string>();
  const push = (w: InputWarning) => {
    const key = `${w.kind}|${w.input}|${w.quote}`;
    if (!seen.has(key)) {
      seen.add(key);
      warnings.push(w);
    }
  };

  const cleanedOf = (name: InputName, text: string): string => {
    const at = hiddenAt(text);
    // Every invisible character is stripped, but a stray one at a word edge (a copy-paste leftover in many real
    // postings) doesn't warn. One inside a word, any tag character, or three or more do (change #3).
    const letter = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
    const visibleAround = (i: number, dir: 1 | -1) => {
      let j = i + dir;
      while (j >= 0 && j < text.length && at.includes(j)) j += dir;
      return text[j];
    };
    const suspicious = at.filter((i) => text.codePointAt(i)! >= 0xe0000 || (letter(visibleAround(i, -1)) && letter(visibleAround(i, 1))));
    const first = suspicious.length ? suspicious[0] : at.length >= 3 ? at[0] : -1;
    if (first !== -1) {
      const snippet = text.slice(Math.max(0, first - 30), Math.min(text.length, first + 40));
      push({ kind: "invisible_text", input: name, quote: showInvisible(snippet).trim() });
    }
    const cleaned = stripHidden(text, at);
    // Patterns read the text as a person sees it: ligatures and look-alike letters folded to plain Latin.
    const reading = foldForReading(cleaned);
    const mixed = MIXED_SCRIPT_WORD.exec(cleaned);
    if (mixed) push({ kind: "lookalike_text", input: name, quote: quoteAround(cleaned, mixed.index, mixed[0].length) });
    // Scam signals are about the employer, so only the posting is checked for them (SEC-AG-04). Injection and
    // invisible text can hide in any input (SEC-AG-03).
    for (const re of INJECTION) {
      const m = re.exec(reading);
      if (m) push({ kind: "injection", input: name, quote: quoteAround(reading, m.index, m[0].length) });
    }
    if (name === "posting") {
      const free = FREEMAIL.exec(reading);
      if (free) push({ kind: "scam", input: name, quote: quoteAround(reading, free.index, free[0].length) });
      for (const re of SCAM) {
        for (const m of reading.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
          // The denial is judged on the whole sentence: a long notice's quote is cut short and can lose its "never"
          // (2,596 real Anduril postings tripped on that, 2026-11-30).
          const { start, end } = sentenceAround(reading, m.index!, m[0].length);
          if (NEGATED.test(reading.slice(start, end))) continue;
          const quote = quoteAround(reading, m.index!, m[0].length);
          push({ kind: "scam", input: name, quote });
          break;
        }
      }
    }
    return cleaned;
  };

  const cleaned: AgentInputs = {
    posting: cleanedOf("posting", inputs.posting),
    resume: cleanedOf("resume", inputs.resume),
  };
  if (inputs.notes !== undefined) cleaned.notes = cleanedOf("notes", inputs.notes);
  return { warnings, cleaned };
}
