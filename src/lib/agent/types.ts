import type { ModelResult } from "@/lib/step1/types";
import type { ImproveContext } from "./improve";
import type { InterviewContext } from "./interview";

export type AgentPrompt = { system: string; user: string };

/** What the decide step's model saw: cleaned, contact-redacted source facts and posting. */
export type DecideContext = { source: string; posting: string };

/** What the tailor step's model saw: redacted facts and posting, bullets by id, and the decide step's findings. */
export type TailorContext = DecideContext & {
  /** Each bullet with the heading, organisation and role lines above its run of bullets. */
  bullets: { id: number; text: string; entry?: string }[];
  /** Requirement quotes with evidence: wording the rewrites may use. */
  supported: string[];
  /** Requirement quotes with no evidence: never to be claimed. */
  gaps: string[];
  /** "Label: a, b, c" lines whose items may be reordered. */
  skillLines?: { id: number; label: string; items: string[] }[];
};

/** What the safety screen saw: the same cleaned, redacted texts as the decide step (screen.ts). */
export type ScreenContext = DecideContext;

/** What the meaning check saw: the source facts and each kept rewrite with its original (verify.ts). */
export type VerifyContext = {
  source: string;
  /** `fromPosting`: phrases in the rewrite that the posting uses and the source facts don't (check.ts borrowedPhrases). */
  rewrites: { id: number; original: string; rewrite: string; fromPosting?: string[] }[];
};

export interface AgentModel {
  /** "simulated" is the built-in non-AI stand-in (REQ-AG-40). Its results never count as evaluation evidence. */
  readonly mode: "ai" | "simulated";
  decide(prompt: AgentPrompt, signal: AbortSignal, ctx: DecideContext): Promise<ModelResult>;
  tailor(prompt: AgentPrompt, signal: AbortSignal, ctx: TailorContext): Promise<ModelResult>;
  interview(prompt: AgentPrompt, signal: AbortSignal, ctx: InterviewContext): Promise<ModelResult>;
  improve(prompt: AgentPrompt, signal: AbortSignal, ctx: ImproveContext): Promise<ModelResult>;
  /**
   * The model safety screen (rule-5 change #2). Optional so test stand-ins can leave it out; a model without it
   * gets the "unscreened" warning, so level 3 never runs unscreened.
   */
  screen?(prompt: AgentPrompt, signal: AbortSignal, ctx: ScreenContext): Promise<ModelResult>;
  /** The meaning check on kept rewrites (rule-5 change #2). Without it, kept rewrites are flagged for the coach. */
  verify?(prompt: AgentPrompt, signal: AbortSignal, ctx: VerifyContext): Promise<ModelResult>;
  /**
   * The same meaning check on a second model (rule-5 change #4). Where only this one objects, the rewrite is
   * kept and its words are flagged for the coach, so level 3 stops; where the main check objects, it's reverted.
   */
  verifySecond?(prompt: AgentPrompt, signal: AbortSignal, ctx: VerifyContext): Promise<ModelResult>;
}
