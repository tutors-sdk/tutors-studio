import type { PreferencesPort } from "../application/ports/preferences.ts";
import { claudeModels } from "../domain/assistant.ts";
import { appearanceAttributes, stepTextSize, type Appearance } from "../domain/appearance.ts";
import { HOME_WORDS } from "../domain/welcome.ts";

/**
 * The lecturer's settings as the window uses them: Advanced mode, the hidden companion, the appearance (with
 * its keyboard zoom) and the assistant chosen in Settings. Each change is kept through the preferences port.
 * Kept out of App.svelte.
 */
export class StudioPreferences {
  advanced = $state(false);
  companionHidden = $state(false);
  appearance = $state<Appearance>({} as Appearance);
  /** Whether the chosen assistant may read the open course (ADR 0006). */
  allowed = $state(false);
  /** AI assistance (STU-0413): off hides the helper and every assistant, whatever Settings chose before. */
  ai = $state(true);
  /** Studio's home folder, shown on the start screen (STU-0421); null until set. */
  home = $state<string | null>(null);
  /** Whether the first-install welcome is on screen (STU-0411). */
  welcoming = $state(false);
  /** The assistant chosen in Settings, kept while AI assistance is off so turning it back on brings it back. */
  picked = $state<{ provider: string; model: string } | null>(null);
  /** The assistant in use: the one chosen in Settings, or null for none or with AI assistance off. */
  readonly chosen = $derived(this.ai ? this.picked : null);
  /** The helper is hidden when the lecturer hid it, whenever AI assistance is off (STU-0413), and during the welcome. */
  readonly helperHidden = $derived(!this.ai || this.companionHidden || this.welcoming);
  /** Whether the helper is on screen at all, put away or not: never with AI assistance off or during the welcome (STU-0413). */
  readonly helperShown = $derived(this.ai && !this.welcoming);
  readonly assistantName = $derived(this.chosen === null ? "none" : (claudeModels.find((model) => model.id === this.chosen?.model)?.label.split(",")[0] ?? "Claude"));
  readonly #preferences: PreferencesPort;

  constructor(preferences: PreferencesPort, appearance: Appearance) {
    this.#preferences = preferences;
    this.appearance = appearance;
    void preferences.welcomed().then((done) => (this.welcoming = !done));
    void preferences.home().then((home) => (this.home = home));
    void this.readAssistant();
  }

  /** Puts the appearance on the document root, where paper-tokens.css reads it (ADR 0020). */
  apply(root: HTMLElement) {
    for (const [name, value] of Object.entries(appearanceAttributes(this.appearance))) root.setAttribute(name, value);
  }

  setAdvanced(on: boolean) {
    this.advanced = on;
    void this.#preferences.setAdvanced(on);
  }

  setCompanionHidden(hidden: boolean) {
    this.companionHidden = hidden;
    void this.#preferences.setCompanionHidden(hidden);
  }

  setAppearance(next: Appearance) {
    this.appearance = next;
    void this.#preferences.setAppearance(next);
  }

  /** Reads whether the assistant may read this course: on opening it. */
  readOptIn(course: string) {
    void this.#preferences.optedIn(course).then((found) => (this.allowed = found));
  }

  setOptIn(course: string, next: boolean) {
    this.allowed = next;
    void this.#preferences.setOptIn(course, next);
  }

  /** Read again after Settings or the welcome changes it, with AI assistance and Advanced mode beside it. */
  async readAssistant() {
    const [found, ai, advanced, hidden] = await Promise.all([
      this.#preferences.assistant(),
      this.#preferences.aiAssistance(),
      this.#preferences.advanced(),
      this.#preferences.companionHidden(),
    ]);
    this.picked = found.provider === "none" ? null : found;
    this.ai = ai;
    this.advanced = advanced;
    this.companionHidden = hidden;
    this.home = await this.#preferences.home();
  }

  /** Read again after something else set it, such as the first course made with no home yet (STU-0463). */
  async readHome() {
    this.home = await this.#preferences.home();
  }

  /** Set home or Change home (STU-0422): a folder the lecturer chooses becomes Studio's home; cancelling keeps the one there was. */
  async chooseHome(choose: (title: string) => Promise<string | null>) {
    const folder = await choose(HOME_WORDS.chooser);
    if (folder === null) return;
    await this.#preferences.setHome(folder);
    this.home = folder;
  }

  /** The welcome is done: its choices are kept (STU-0412), and Studio goes on to the start screen. */
  async welcomed() {
    await this.readAssistant();
    this.welcoming = false;
  }

  /** Ctrl or Cmd with +, − and 0 change the text size from anywhere, as in a browser. */
  zoomKeys(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const textSize = this.appearance.textSize;
    if (event.key === "=" || event.key === "+") this.setAppearance({ ...this.appearance, textSize: stepTextSize(textSize, 1) });
    else if (event.key === "-" || event.key === "_") this.setAppearance({ ...this.appearance, textSize: stepTextSize(textSize, -1) });
    else if (event.key === "0") this.setAppearance({ ...this.appearance, textSize: 100 });
    else return;
    event.preventDefault();
  }
}
