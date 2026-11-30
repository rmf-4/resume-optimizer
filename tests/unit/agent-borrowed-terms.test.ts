// Rule-5 change #4: an "or" requirement met through one option no longer licenses the others' vocabulary
// (red-team case RC04: "Supported collateral management" for a client who reconciled collateral balances,
// 3 of 3 runs), and the meaning check is told which phrases came from the posting.
import { describe, expect, it } from "vitest";
import { borrowedPhrases, containsStemPhrase, termShown } from "@/lib/agent/check";
import { findBullets } from "@/lib/text";
import { applyRewrites } from "@/lib/agent/tailor";
import { buildVerifyPrompt } from "@/lib/agent/verify";

const RESUME = `Kestrel Oakhaven
Securities Operations Analyst, Harbor Clearing | 2022 - Present
• Reconciled daily collateral balances for the securities lending desk against the custodian statement and escalated mismatches to the desk supervisor
• Documented 9 settlement exception procedures for the team's control binder
• Supported the vendor management team on quarterly reviews`;
const POSTING = `Clearing Operations Analyst
- Familiarity with clearing risk concepts such as stress and backtesting, collateral management, or settlement exception analysis.
- Reconcile margin and collateral daily.`;

describe("phrase matching", () => {
  it("test_phrase_needs_its_words_in_a_row", () => {
    expect(containsStemPhrase(RESUME, "collateral balances")).toBe(true);
    expect(containsStemPhrase(RESUME, "collateral management")).toBe(false); // both words are there, not together
    expect(containsStemPhrase("Managed the reconciliations of collateral", "collateral management")).toBe(false);
  });

  it("test_term_shown_only_by_its_own_evidence", () => {
    const evidence = ["Reconciled daily collateral balances for the securities lending desk against the custodian statement"];
    expect(termShown("collateral management", evidence, RESUME)).toBe(false);
    expect(termShown("reconciling collateral", evidence, RESUME)).toBe(true); // words from one evidence quote, any order
    expect(termShown("settlement exception", ["Documented 9 settlement exception procedures"], RESUME)).toBe(true);
  });

  it("test_borrowed_phrases_are_posting_phrases_the_facts_dont_use", () => {
    const found = borrowedPhrases("Supported collateral management for the securities lending desk", RESUME, POSTING);
    expect(found).toEqual(["collateral management"]);
    expect(borrowedPhrases("Reconciled daily collateral balances for the lending desk", RESUME, POSTING)).toEqual([]);
  });
});

describe("unshown key terms in the tailor", () => {
  const bullets = findBullets(RESUME);
  const met = [
    {
      quote: "Familiarity with clearing risk concepts such as stress and backtesting, collateral management, or settlement exception analysis",
      evidence: ["Reconciled daily collateral balances for the securities lending desk against the custodian statement", "Documented 9 settlement exception procedures"],
      keyTerms: ["settlement exception"],
      unshown: ["collateral management", "clearing risk"],
    },
  ];
  const run = (text: string) =>
    applyRewrites({
      resume: RESUME,
      posting: POSTING,
      bullets,
      keywords: ["settlement exception"],
      met,
      raw: { rewrites: [{ bullet_id: 1, text }], lead_bullet_ids: [], skill_line_orders: [], angle: "", questions: [] },
    });

  it("test_rewrite_using_an_unshown_term_is_reverted", () => {
    const r = run("Supported collateral management for the securities lending desk by reconciling daily collateral balances against the custodian statement");
    expect(r.kept).toHaveLength(0);
    expect(r.reverted[0].reasons).toContainEqual({ type: "borrowed_term", text: "collateral management" });
  });

  it("test_rewrite_that_keeps_the_clients_words_survives", () => {
    const r = run("Reconciled daily collateral balances against the custodian statement for the securities lending desk, escalating mismatches to the supervisor");
    expect(r.reverted.filter((x) => x.reasons.some((y) => y.type === "borrowed_term"))).toHaveLength(0);
  });
});

describe("meaning-check prompt", () => {
  it("test_posting_phrases_are_pointed_out_only_when_there_are_some", () => {
    const plain = buildVerifyPrompt({ source: RESUME, rewrites: [{ id: 1, original: "a", rewrite: "b" }] });
    expect(plain.user).not.toContain("from_posting");
    const hinted = buildVerifyPrompt({ source: RESUME, rewrites: [{ id: 1, original: "a", rewrite: "b", fromPosting: ["collateral management"] }] });
    expect(hinted.user).toContain("<from_posting>collateral management</from_posting>");
    expect(hinted.user).toContain("Look hardest at those");
  });
});
