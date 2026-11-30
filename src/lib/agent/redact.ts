import { EMAIL, PHONE, URL_RE, trimTrailingPunct } from "./patterns";

/**
 * Replaces email addresses, links and phone numbers with fixed tokens before any model call (SEC-AG-06),
 * so the model can't repeat contact details it never saw.
 */
/**
 * The posting as the safety screen sees it (rule-5 change #4). Contact details are still hidden, but each email
 * keeps its domain and each link its host: "write to [email]@gmail.com" is a scam signal, and full redaction hid
 * it (red-team case SA03, missed in 6 of 6 runs). Only for the posting: the client's résumé and notes stay fully
 * redacted (SEC-AG-06).
 */
export function redactPostingForScreen(text: string): string {
  const keepTrailing = (match: string) => match.slice(trimTrailingPunct(match).length);
  return text
    .replace(EMAIL, (m) => `[email]@${trimTrailingPunct(m).split("@")[1]}${keepTrailing(m)}`)
    .replace(URL_RE, (m) => {
      const core = trimTrailingPunct(m);
      const host = core.replace(/^(?:https?:\/\/)?(?:www\.)?/i, "").split(/[/?#]/)[0];
      return (core.includes("/") || /^https?:/i.test(core) ? `[link to ${host}]` : core) + keepTrailing(m);
    })
    .replace(PHONE, "[phone]");
}

export function redactContacts(text: string): string {
  const keepTrailing = (token: string) => (match: string) => token + match.slice(trimTrailingPunct(match).length);
  return text
    .replace(EMAIL, keepTrailing("[email]"))
    .replace(URL_RE, keepTrailing("[link]"))
    .replace(PHONE, "[phone]");
}
