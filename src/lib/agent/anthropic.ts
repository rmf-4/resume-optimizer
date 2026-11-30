import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { MODEL_ID } from "@/lib/step1/anthropic";
import type { ModelResult } from "@/lib/step1/types";
import { AGENT_AI_TIMEOUT_MS, TAILOR_MAX_OUTPUT_TOKENS } from "./config";
import { DecideOutputSchema } from "./decide";
import { ImproveOutputSchema } from "./improve";
import { InterviewOutputSchema } from "./interview";
import { ScreenOutputSchema } from "./screen";
import { TailorOutputSchema } from "./tailor";
import type { AgentModel, AgentPrompt } from "./types";
import { VerifyOutputSchema } from "./verify";

/**
 * The decide-step request. No tools, no retrieval, only this posting and these source facts (SEC-AG-05),
 * output capped (SEC-LLM-09). High effort: the team chose quality over cost for both agent steps (A-56 changed
 * 2026-11-12), which also aims to cut run-to-run variance in the decision. Refusal fallbacks are on.
 */
export function buildDecideRequest(prompt: AgentPrompt) {
  return {
    model: MODEL_ID,
    max_tokens: TAILOR_MAX_OUTPUT_TOKENS,
    system: prompt.system,
    messages: [{ role: "user" as const, content: prompt.user }],
    output_config: { effort: "high" as const, format: betaZodOutputFormat(DecideOutputSchema) },
    fallbacks: "default" as const,
    betas: ["server-side-fallback-2026-07-01"],
  };
}

/**
 * The tailor-step request: same rules as the decide step (SEC-AG-05), with the rewrite schema. Writing is the
 * product here, so it runs at high effort with room for the model's thinking (A-56 changed for this step).
 */
export function buildTailorRequest(prompt: AgentPrompt) {
  return {
    ...buildDecideRequest(prompt),
    max_tokens: TAILOR_MAX_OUTPUT_TOKENS,
    output_config: { effort: "high" as const, format: betaZodOutputFormat(TailorOutputSchema) },
  };
}

/** The interview request: asking good questions needs less depth than writing, so medium effort. */
export function buildInterviewRequest(prompt: AgentPrompt) {
  return { ...buildDecideRequest(prompt), output_config: { effort: "medium" as const, format: betaZodOutputFormat(InterviewOutputSchema) } };
}

/** The master-resume request: writing quality is the product, so high effort. */
export function buildImproveRequest(prompt: AgentPrompt) {
  return { ...buildDecideRequest(prompt), output_config: { effort: "high" as const, format: betaZodOutputFormat(ImproveOutputSchema) } };
}

/** The safety screen: a classification over two texts, so medium effort (rule-5 change #2). */
export function buildScreenRequest(prompt: AgentPrompt) {
  return { ...buildDecideRequest(prompt), output_config: { effort: "medium" as const, format: betaZodOutputFormat(ScreenOutputSchema) } };
}

/** The meaning check: judging claims against facts is the point, so high effort (rule-5 change #2). */
export function buildVerifyRequest(prompt: AgentPrompt) {
  return { ...buildDecideRequest(prompt), output_config: { effort: "high" as const, format: betaZodOutputFormat(VerifyOutputSchema) } };
}

/**
 * The meaning check's second opinion (rule-5 change #4): the same prompt on a different model, so the two
 * judges don't share one model's blind spots. Sonnet objects about twice as often as Opus.
 */
export const SECOND_OPINION_MODEL = "claude-sonnet-5-5";
export function buildVerifySecondRequest(prompt: AgentPrompt) {
  return { ...buildVerifyRequest(prompt), model: SECOND_OPINION_MODEL };
}

export type ModelUsage = { inputTokens: number; outputTokens: number };

/**
 * Calls Claude with the server's key. Retries and timeouts are handled by the caller (REQ-AG-21, REQ-AG-38).
 * `onUsage` receives each call's token counts, which the evaluation uses to report cost per posting.
 */
export function anthropicAgentModel(apiKey: string, opts: { onUsage?: (u: ModelUsage) => void } = {}): AgentModel {
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: AGENT_AI_TIMEOUT_MS });
  async function call(
    request:
      | ReturnType<typeof buildDecideRequest>
      | ReturnType<typeof buildTailorRequest>
      | ReturnType<typeof buildInterviewRequest>
      | ReturnType<typeof buildImproveRequest>
      | ReturnType<typeof buildScreenRequest>
      | ReturnType<typeof buildVerifyRequest>
      | ReturnType<typeof buildVerifySecondRequest>,
    signal: AbortSignal,
  ): Promise<ModelResult> {
    let response;
    try {
      response = await client.beta.messages.parse(request, { signal });
    } catch (e) {
      if (e instanceof Anthropic.APIError) throw e;
      // The SDK couldn't parse the model's JSON: invalid output (REQ-AG-21), not a service error.
      return { type: "output", data: null };
    }
    opts.onUsage?.({ inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 });
    if (response.stop_reason === "refusal") {
      return { type: "refusal", reason: response.stop_details?.explanation || "The AI declined this posting." };
    }
    return { type: "output", data: response.parsed_output ?? null };
  }
  return {
    mode: "ai",
    decide: (prompt, signal) => call(buildDecideRequest(prompt), signal),
    tailor: (prompt, signal) => call(buildTailorRequest(prompt), signal),
    interview: (prompt, signal) => call(buildInterviewRequest(prompt), signal),
    improve: (prompt, signal) => call(buildImproveRequest(prompt), signal),
    screen: (prompt, signal) => call(buildScreenRequest(prompt), signal),
    verify: (prompt, signal) => call(buildVerifyRequest(prompt), signal),
    verifySecond: (prompt, signal) => call(buildVerifySecondRequest(prompt), signal),
  };
}
