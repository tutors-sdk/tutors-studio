import { readAppearance, type Appearance } from "../../domain/appearance.ts";
import type { PreferencesPort } from "../ports/preferences.ts";
import type { SecretsPort } from "../ports/secrets.ts";
import type { SettingsPort } from "../ports/settings.ts";
import { knownClaudeModel, localModelFrom, smallestFirst, type AssistantProvider } from "../../domain/assistant.ts";
import { needsWelcome, type WelcomeChoices } from "../../domain/welcome.ts";
import type { LocalModelsPort } from "../ports/local-models.ts";

/** The keychain name of the Claude API key (ADR 0016). */
export const ASSISTANT_KEY = "anthropic-api-key";

/** Settings over the settings store and the keychain: secrets never touch the store (ADR 0016). */
export function createPreferences(deps: { settings: SettingsPort; secrets: SecretsPort; localModels?: LocalModelsPort }): PreferencesPort {
  const { settings, secrets } = deps;
  const localModels = async () => {
    const found = deps.localModels === undefined ? null : await deps.localModels.models();
    return found === null ? null : smallestFirst(found);
  };
  return {
    advanced: async () => (await settings.get("advanced")) === true,
    setAdvanced: (on: boolean) => settings.set("advanced", on),
    companionHidden: async () => (await settings.get("companionHidden")) === true,
    setCompanionHidden: (hidden: boolean) => settings.set("companionHidden", hidden),
    aiAssistance: async () => (await settings.get("aiAssistance")) !== false,
    setAiAssistance: (on: boolean) => settings.set("aiAssistance", on),
    tutorsWindow: async () => (await settings.get("tutorsWindow")) === true,
    setTutorsWindow: (on: boolean) => settings.set("tutorsWindow", on),
    home: async () => (await settings.get("homeFolder")) ?? null,
    setHome: (folder: string) => settings.set("homeFolder", folder),
    welcomed: async () => !needsWelcome({ welcomed: (await settings.get("welcomed")) === true, courses: (await settings.get("recentCourses"))?.length ?? 0 }),
    async finishWelcome(choices: WelcomeChoices) {
      await settings.set("advanced", choices.powerUser);
      await settings.set("aiAssistance", choices.ai);
      await settings.set("tutorsWindow", choices.tutorsWindow);
      if (choices.home !== null) await settings.set("homeFolder", choices.home);
      if (choices.ai) {
        // Choosing AI assistance shows the helper, even one hidden before; the assistant is only set when one was chosen.
        await settings.set("companionHidden", false);
        if (choices.assistant !== "none") await settings.set("assistant", choices.assistant);
      }
      await settings.set("welcomed", true);
    },
    async appearance() {
      return readAppearance(await settings.get("appearance"));
    },
    async setAppearance(appearance: Appearance) {
      await settings.set("appearance", readAppearance(appearance));
    },
    async assistant() {
      const stored = await settings.get("assistant");
      const provider: AssistantProvider = stored === "anthropic" || stored === "ollama" ? stored : "none";
      const chosen = await settings.get("assistantModel");
      const found = provider === "ollama" ? await localModels() : null;
      // With Ollama closed, keep the lecturer's choice, so the reason given is that Ollama is closed, not that no model is chosen.
      const model = provider !== "ollama" ? knownClaudeModel(chosen) : found === null ? (chosen ?? "") : localModelFrom(chosen, found);
      return { provider, model, keySet: ((await secrets.get(ASSISTANT_KEY)) ?? "") !== "" };
    },
    async setAssistant(provider: AssistantProvider, model: string) {
      await settings.set("assistant", provider);
      await settings.set("assistantModel", provider === "ollama" ? model.trim() : knownClaudeModel(model));
    },
    localModels,
    async downloadLocalModel(name: string) {
      if (deps.localModels === undefined) return;
      await deps.localModels.download(name);
      await settings.set("assistant", "ollama");
      await settings.set("assistantModel", name);
    },
    async assistantKey() {
      const key = (await secrets.get(ASSISTANT_KEY)) ?? "";
      return key === "" ? null : key;
    },
    async setAssistantKey(key: string) {
      await secrets.set(ASSISTANT_KEY, key.trim());
    },
    async optedIn(course: string) {
      return (await settings.get("remoteOptIn")).includes(course);
    },
    async setOptIn(course: string, allowed: boolean) {
      const others = (await settings.get("remoteOptIn")).filter((root) => root !== course);
      await settings.set("remoteOptIn", allowed ? [...others, course] : others);
    },
  };
}
