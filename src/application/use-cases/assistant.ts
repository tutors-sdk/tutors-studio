import type { Finding } from "../../domain/finding.ts";
import { knownClaudeModel } from "../../domain/assistant.ts";
import { TRIAL_WORDS } from "../../domain/tutor-trial.ts";
import { AssistantUnavailable, type AssistantCapabilities, type AssistantPort } from "../ports/assistant.ts";
import type { TutorPort } from "../ports/tutor.ts";
import type { PreferencesPort } from "../ports/preferences.ts";

/** How Studio builds each model it can bind, given the lecturer's key and model. Named in main.ts and headless.ts. */
export interface ModelProviders<T> {
  anthropic: (options: { apiKey: string; model: string }) => T;
  /** A model on this computer (ADR 0028); left out where there is none, as in the headless CLI. */
  ollama?: (options: { model: string }) => T;
}
export type AssistantProviders = ModelProviders<AssistantPort>;

interface ChosenDeps<T> {
  preferences: PreferencesPort;
  course: string;
  providers: ModelProviders<T>;
}

/**
 * What the lecturer chose in Settings, bound for one course, or null for none. Throws AssistantUnavailable when
 * one is chosen but can't be used here: a remote one gets nothing from a course the lecturer hasn't allowed it
 * to read (ADR 0006).
 */
async function bindChosen<T extends { capabilities(): { local: boolean } }>(deps: ChosenDeps<T>): Promise<T | null> {
  const choice = await deps.preferences.assistant();
  if (choice.provider === "none") return null;
  if (choice.provider === "ollama") {
    if (deps.providers.ollama === undefined || choice.model === "")
      throw new AssistantUnavailable("No model on this computer is chosen yet. Choose one in Settings, under Assistant.");
    // Nothing leaves the computer, so no course needs the lecturer's permission first (ADR 0006).
    return deps.providers.ollama({ model: choice.model });
  }
  const apiKey = await deps.preferences.assistantKey();
  if (apiKey === null) throw new AssistantUnavailable("Claude has no API key yet. Make one in the Claude Console under API keys and paste it in Settings.");
  const chosen = deps.providers.anthropic({ apiKey, model: knownClaudeModel(choice.model) });
  if (!chosen.capabilities().local && !(await deps.preferences.optedIn(deps.course)))
    throw new AssistantUnavailable("Claude can't read this course yet, so nothing was sent. Allow it on the Check and publish screen.");
  return chosen;
}

const NONE: AssistantCapabilities = { streaming: false, maxContext: 0, local: true, modelId: null };

/**
 * The assistant the lecturer chose in Settings, for one course, read again at every call so a change in
 * Settings applies at once. With no assistant chosen, every method answers nothing, as the none adapter does.
 */
export function chosenAssistant(deps: ChosenDeps<AssistantPort>): AssistantPort {
  let capabilities = NONE;
  const bound = async (): Promise<AssistantPort | null> => {
    const assistant = await bindChosen(deps);
    capabilities = assistant?.capabilities() ?? NONE;
    return assistant;
  };
  return {
    capabilities: () => capabilities,
    explain: async (finding: Finding) => (await bound())?.explain(finding) ?? "",
    answer: async (question, context) => (await bound())?.answer(question, context) ?? "",
    suggest: async (task, context) => (await bound())?.suggest(task, context) ?? [],
    draft: async (kind, brief) => (await bound())?.draft(kind, brief) ?? "",
    review: async (findings) => (await bound())?.review(findings) ?? [],
  };
}

/** The tutor a lecturer tries, on the model they chose in Settings and under the same permission to read the course (ADR 0087). */
export function chosenTutor(deps: ChosenDeps<TutorPort>): TutorPort {
  let capabilities: ReturnType<TutorPort["capabilities"]> = { local: true, model: null };
  const bound = async (): Promise<TutorPort> => {
    const tutor = await bindChosen(deps);
    capabilities = tutor?.capabilities() ?? { local: true, model: null };
    if (tutor === null) throw new AssistantUnavailable(TRIAL_WORDS.noModel);
    return tutor;
  };
  return {
    capabilities: () => capabilities,
    async problem() {
      try {
        return await (await bound()).problem();
      } catch (error) {
        if (error instanceof AssistantUnavailable) return error.message;
        throw error;
      }
    },
    ask: async (question) => (await bound()).ask(question),
    judge: async (question, expected) => (await bound()).judge(question, expected),
  };
}
