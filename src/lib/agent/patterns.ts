// Patterns shared by the checker (REQ-AG-19), contact redaction (SEC-AG-06) and input warnings (SEC-AG-03).

export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
export const URL_RE =
  /\b(?:https?:\/\/|www\.)[^\s<>()"']+|\b(?:[A-Za-z0-9-]+\.)+(?:com|org|net|io|dev|ai|edu|co|me|app|gov|us)\b(?:\/[^\s<>()"']*)?/gi;
export const PHONE = /(?<![\w])(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/g;

/**
 * Every character Unicode marks as default-ignorable: zero-width and joiner characters, bidi controls, soft
 * hyphen, the combining grapheme joiner (U+034F), Hangul and other fillers, variation selectors and tag
 * characters. These render as nothing, so a person can't see them. Changed 2026-11-29 (rule-5 change #2) from a
 * hand-written list that missed U+034F in the red team.
 */
export const INVISIBLE = /\p{Default_Ignorable_Code_Point}/gu;

const PICTO = /\p{Extended_Pictographic}/u;

/**
 * True when the invisible character at `index` is ordinary emoji plumbing, not hidden text: a variation selector
 * after an emoji or keycap base, or a zero-width joiner between two emoji. These stay in the text and don't warn.
 */
export function isEmojiJoiner(text: string, index: number): boolean {
  const c = text.codePointAt(index)!;
  const before = [...text.slice(Math.max(0, index - 4), index)].pop() ?? "";
  const after = [...text.slice(index + 1, index + 5)][0] ?? "";
  if (c === 0xfe0e || c === 0xfe0f) return PICTO.test(before) || /[#*0-9]/.test(before);
  if (c === 0x200d) {
    const prev = before.codePointAt(0) ?? 0;
    const prevOk = PICTO.test(before) || prev === 0xfe0f || (prev >= 0x1f3fb && prev <= 0x1f3ff);
    return prevOk && PICTO.test(after);
  }
  return false;
}

/** Trailing punctuation that ends a sentence rather than a URL or email. */
export function trimTrailingPunct(text: string): string {
  return text.replace(/[.,;:!?)\]]+$/, "");
}
