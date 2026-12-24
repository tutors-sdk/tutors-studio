import Anthropic from "@anthropic-ai/sdk";
import { buildMessages, PROMPT_VERSION, responseSchema } from "@tutors-ai/adapter-ollama";
import { ASSISTANCE_DEPTHS, PortError, type AssistanceDepth, type Completion, type CompletionRequest, type LanguageModel } from "@tutors-ai/core";
import { AssistantUnavailable } from "../../../application/ports/assistant.ts";
import { claudeProblem } from "../../../domain/assistant.ts";

const failed = (kind: PortError["kind"], message: string) => new PortError("LanguageModel", kind, message);
/** A failure with the lecturer's sentence for it as its cause, which the tutor shows. */
const problem = (kind: PortError["kind"], message: string, words: string) => Object.assign(failed(kind, message), { cause: new AssistantUnavailable(words) });

/** The port asks for a content digest. Anthropic publishes none for its weights, so this one is of the model's own id: it tells models apart and claims no more. */
async function digestOf(id: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`anthropic/${id}`));
  return `sha256:${[...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Claude as the tutor's model, for a lecturer trying their course (ADR 0087): the platform itself runs only
 * open-weight models. It is given the prompt the platform gives Ollama, so what differs is the model alone.
 */
export function anthropicTutorModel(options: { apiKey: string; model: string; fetch?: typeof fetch }): LanguageModel {
  const client = new Anthropic({ apiKey: options.apiKey, dangerouslyAllowBrowser: true, maxRetries: 0, ...(options.fetch ? { fetch: options.fetch } : {}) });

  async function complete(request: CompletionRequest): Promise<Completion> {
    const [system, ...turns] = buildMessages(request);
    let response;
    try {
      response = await client.beta.messages.create(
        {
          model: options.model,
          max_tokens: 4096,
          output_config: { effort: "low", format: { type: "json_schema", schema: { ...responseSchema(request.bound.maxDepth), additionalProperties: false } } },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: system.content,
          messages: turns.map(({ role, content }) => ({ role: role === "assistant" ? "assistant" : "user", content })),
        },
        { timeout: request.timeoutMs },
      );
    } catch (error) {
      if (error instanceof Anthropic.APIConnectionTimeoutError) throw failed("timeout", `Claude did not answer within ${request.timeoutMs}ms`);
      if (error instanceof Anthropic.APIConnectionError) throw problem("unavailable", "Claude could not be reached", claudeProblem(null));
      if (error instanceof Anthropic.APIError && typeof error.status === "number")
        throw problem(error.status === 429 || error.status >= 500 ? "unavailable" : "rejected", `Claude answered ${error.status}`, claudeProblem(error.status));
      throw error;
    }
    if (response.stop_reason === "refusal") throw problem("rejected", "Claude declined to answer", "Claude declined to answer this one.");
    const { depth, citations, text } = parsed(response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join(""));
    return {
      depth,
      citations,
      text,
      usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
      model: { name: response.model, digest: await digestOf(response.model) },
      promptVersion: PROMPT_VERSION,
    };
  }

  return {
    complete,
    async *stream(request) {
      const completion = await complete(request);
      yield { kind: "delta", text: completion.text };
      yield { kind: "done", completion };
    },
  };
}

function parsed(json: string): { depth: AssistanceDepth; citations: string[]; text: string } {
  try {
    const { depth, citations, text } = JSON.parse(json) as Record<string, unknown>;
    if (
      (ASSISTANCE_DEPTHS as readonly unknown[]).includes(depth) &&
      Array.isArray(citations) &&
      citations.every((id): id is string => typeof id === "string") &&
      typeof text === "string" &&
      text !== ""
    )
      return { depth: depth as AssistanceDepth, citations, text };
  } catch {
    // Not JSON at all: the same failure as JSON of another shape.
  }
  throw failed("invalid-response", "Claude's answer does not match the schema it was given");
}
