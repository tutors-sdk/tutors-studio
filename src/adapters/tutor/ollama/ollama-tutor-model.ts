import { OllamaLanguageModel } from "@tutors-ai/adapter-ollama";
import { PortError, type CompletionRequest, type LanguageModel } from "@tutors-ai/core";
import { OLLAMA } from "../../../domain/assistant.ts";

/**
 * A model on this computer as the tutor's model, through the platform's own Ollama adapter. The platform answers
 * only from weights it can name, so the digest Ollama gives for the chosen model is read first and held to.
 */
export function ollamaTutorModel(options: { model: string; fetch?: typeof fetch }): LanguageModel {
  const send = options.fetch ?? fetch;
  // No Origin reaches Ollama, which turns away the installed Windows build's (STU-0476, ADR 0028).
  const plain: typeof fetch = (url, init) => send(url, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), origin: "" } });
  async function pinned(request: CompletionRequest): Promise<LanguageModel> {
    let models: { name: string; digest: string }[];
    try {
      const answered = await plain(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(request.timeoutMs) });
      models = ((await answered.json()) as { models?: typeof models }).models ?? [];
    } catch (error) {
      throw new PortError("LanguageModel", (error as Error).name === "TimeoutError" ? "timeout" : "unavailable", "Ollama could not be reached");
    }
    const found = models.find((known) => known.name === options.model);
    if (found === undefined) throw new PortError("LanguageModel", "rejected", `Ollama has no model ${options.model}`);
    return new OllamaLanguageModel({ baseUrl: OLLAMA, model: options.model, digest: found.digest, fetch: plain });
  }
  return {
    complete: async (request) => (await pinned(request)).complete(request),
    async *stream(request) {
      yield* (await pinned(request)).stream(request);
    },
  };
}
