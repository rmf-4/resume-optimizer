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

describe("change #5: causal upgrades (peer review F5)", () => {
  it("test_passive_result_rewritten_as_the_clients_doing_is_caught", async () => {
    const { causalUpgrade } = await import("@/lib/agent/tailor");
    const orig = "Built a monthly revenue forecast in Excel for 3 business units; forecast error fell from 9% to 5%.";
    expect(causalUpgrade(orig, "Cut forecast error from 9% to 5% by building a monthly Excel revenue forecast for 3 business units")).toBe("Cut");
    expect(causalUpgrade(orig, "Built a monthly Excel revenue forecast for 3 business units, cutting forecast error from 9% to 5%")).toBe("cutting");
    expect(causalUpgrade(orig, "Built a monthly Excel revenue forecast for 3 business units; forecast error fell from 9% to 5%")).toBeNull();
    // Already the client's doing in the facts: fine.
    expect(causalUpgrade("Reduced invoice errors by 30% by rebuilding the template; errors fell", "Cut invoice errors by 30% by rebuilding the template")).toBeNull();
  });
});

describe("change #5: evidence only in the coach's notes is labelled (peer review F3)", () => {
  it("test_notes_only_requirements_are_listed_and_explained", async () => {
    const { runDecide } = await import("@/lib/agent/run");
    const { simulatedModel } = await import("@/lib/agent/simulated");
    const m = {
      ...simulatedModel,
      async screen() {
        return { type: "output" as const, data: { flags: [] } };
      },
      async decide() {
        return {
          type: "output" as const,
          data: {
            requirements: [
              { quote: "Experience leading small project teams", priority: "must", kind: "skill", evidence: ["Casey led a team of 12 analysts"], key_terms: [] },
              { quote: "Strong Excel", priority: "must", kind: "skill", evidence: ["Built a monthly revenue forecast in Excel"], key_terms: [] },
              { quote: "Variance reports", priority: "must", kind: "skill", evidence: ["preparing variance reports"], key_terms: [] },
            ],
          },
        };
      },
    };
    const resume = "Casey Rowan\nFinancial Analyst | June 2023 to present\n• Built a monthly revenue forecast in Excel for 3 business units\n• Contributed to the annual budget process by preparing variance reports";
    const posting = "Financial Analyst\n- Experience leading small project teams\n- Strong Excel\n- Variance reports\n" + "We build software. ".repeat(10);
    const out = await runDecide({ resume, posting, notes: "Casey led a team of 12 analysts." }, m);
    if (!out.ok) throw new Error("decide failed");
    expect(out.result.notesOnly).toEqual(["Experience leading small project teams"]);
    expect(out.result.reasons.join(" ")).toContain("met only by the coach's notes");
  });
});
