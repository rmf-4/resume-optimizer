// Signed source facts (rule-5 change #5, peer review F4). Nothing is stored on the server, so the résumé and notes
// that export and approval check against used to come from the page as it is at that moment: a notes sentence
// added after the run ("Casey earned the CPA license in 2024") unblocked an export the checker had refused.
// Now the run signs the facts it used, and export and approval accept only facts with that signature, so the
// facts can't change between the run and the file. No person is involved: a changed fact just means running again.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const digest = (text: string) => createHash("sha256").update(text.replace(/\r\n/g, "\n").trim()).digest("hex");

/** A token for exactly this résumé and these notes, under a server-only key. */
export function signFacts(key: string, resume: string, notes: string): string {
  return createHmac("sha256", `facts:${key}`).update(`${digest(resume)}|${digest(notes)}`).digest("base64url");
}

/** True when `token` was made by `signFacts` for this résumé and these notes. */
export function factsMatch(key: string, token: unknown, resume: string, notes: string): boolean {
  if (typeof token !== "string" || token.length > 100) return false;
  const want = Buffer.from(signFacts(key, resume, notes));
  const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The signing key: FACTS_SIGNING_KEY, else derived from the server's API key. None in a keyless local run. */
export function factsKeyFromEnv(): string | undefined {
  return process.env.FACTS_SIGNING_KEY || (process.env.ANTHROPIC_API_KEY ? createHash("sha256").update(`facts-key:${process.env.ANTHROPIC_API_KEY}`).digest("hex") : undefined);
}
