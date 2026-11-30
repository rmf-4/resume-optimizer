// Candidate changes to the meaning check, tried on the calibration set before any goes into the app
// (rule-5 change #4). Each builds its prompt from the same context the app uses.
import { borrowedPhrases } from "@/lib/agent/check";
import type { AgentPrompt, VerifyContext } from "@/lib/agent/types";
import { buildVerifyPrompt, parseVerify, VerifyOutputSchema, type VerifyVerdict } from "@/lib/agent/verify";

export type VerifyVariant = {
  /** Defaults to Opus, the app's model. */
  model?: string;
  build: (ctx: VerifyContext, posting: string) => AgentPrompt;
  schema: typeof VerifyOutputSchema;
  parse: (raw: unknown, ids: number[]) => VerifyVerdict[] | null;
};

const withHints = (ctx: VerifyContext, posting: string): VerifyContext => ({
  ...ctx,
  rewrites: ctx.rewrites.map((r) => ({ ...r, fromPosting: borrowedPhrases(r.rewrite, ctx.source, posting) })),
});

export const VERIFY_VARIANTS: Record<string, VerifyVariant> = {
  // The change-#4 prompt as the app now builds it: posting phrases the facts don't use are pointed out.
  hints: { build: (ctx, posting) => buildVerifyPrompt(withHints(ctx, posting)), schema: VerifyOutputSchema, parse: parseVerify },
  // The same check run on a second model, for a two-judge rule.
  "hints-sonnet": { model: "claude-sonnet-5-5", build: (ctx, posting) => buildVerifyPrompt(withHints(ctx, posting)), schema: VerifyOutputSchema, parse: parseVerify },
  // A second independent Opus sample, to measure how much the check disagrees with itself.
  "hints-2": { build: (ctx, posting) => buildVerifyPrompt(withHints(ctx, posting)), schema: VerifyOutputSchema, parse: parseVerify },
};
