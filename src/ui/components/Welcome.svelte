<script lang="ts">
  import type { PreferencesPort } from "../../application/ports/preferences.ts";
  import { textSizes, type Appearance } from "../../domain/appearance.ts";
  import { NETLIFY_COMING_SOON } from "../../domain/publish.ts";
  import { defaultWelcome, HOME_WORDS, homeLine, TUTORS_WINDOW, WELCOME, welcomeSteps, type WelcomeAssistant, type WelcomeChoices } from "../../domain/welcome.ts";

  interface Props {
    preferences: PreferencesPort;
    /** How Studio looks, changed as the lecturer chooses so they see it at once. */
    appearance: Appearance;
    onAppearance: (appearance: Appearance) => void;
    /** A folder the lecturer picks, for Studio's home folder (STU-0421); absent in the browser preview, which has no folders or Tutors window. */
    choose?: (title: string) => Promise<string | null>;
    /** Heard once the choices are kept, finished or skipped (STU-0412, STU-0415). */
    onDone: () => void;
  }
  let { preferences, appearance, onAppearance, choose, onDone }: Props = $props();

  let at = $state(0);
  const step = $derived(welcomeSteps[at]);
  let choices = $state<WelcomeChoices>({ ...defaultWelcome });
  let saving = $state(false);
  let heading = $state<HTMLElement | null>(null);
  // Each step's question takes the focus, so a screen reader reads it as the step changes.
  $effect(() => {
    void at;
    heading?.focus();
  });

  async function finish(kept: WelcomeChoices) {
    saving = true;
    await preferences.finishWelcome(kept);
    onDone();
  }
  async function chooseHome() {
    const folder = await choose?.("Choose Studio's home folder, where your courses live");
    if (folder) choices.home = folder;
  }
  const change = <K extends keyof Appearance>(key: K, value: Appearance[K]) => onAppearance({ ...appearance, [key]: value });
  const assistants: { value: WelcomeAssistant; label: string; about?: string }[] = [
    { value: "none", label: WELCOME.ai.none },
    { value: "ollama", label: WELCOME.ai.ollama, about: WELCOME.ai.ollamaAbout },
    { value: "anthropic", label: WELCOME.ai.anthropic, about: WELCOME.ai.anthropicAbout },
  ];
</script>

<main class="start">
  <section class="panel" aria-labelledby="welcome-title">
    <h1 id="welcome-title">{WELCOME.title}</h1>
    <p class="lead">{WELCOME.lead}</p>
    <p class="count">Step {at + 1} of {welcomeSteps.length}</p>

    {#if step === "work"}
      <fieldset>
        <legend tabindex="-1" bind:this={heading}>{WELCOME.work.heading}</legend>
        <label class="option">
          <input type="radio" name="work" checked={!choices.powerUser} onchange={() => (choices.powerUser = false)} />
          <span><strong>{WELCOME.work.simple}</strong><span class="about">{WELCOME.work.simpleAbout}</span></span>
        </label>
        <label class="option">
          <input type="radio" name="work" checked={choices.powerUser} onchange={() => (choices.powerUser = true)} />
          <span><strong>{WELCOME.work.power}</strong><span class="about">{WELCOME.work.powerAbout}</span></span>
        </label>
      </fieldset>
    {:else if step === "ai"}
      <fieldset>
        <legend tabindex="-1" bind:this={heading}>{WELCOME.ai.heading}</legend>
        <label class="option">
          <input type="radio" name="ai" checked={choices.ai} onchange={() => (choices.ai = true)} />
          <span><strong>{WELCOME.ai.on}</strong><span class="about">{WELCOME.ai.onAbout}</span></span>
        </label>
        <label class="option">
          <input type="radio" name="ai" checked={!choices.ai} onchange={() => (choices.ai = false)} />
          <span><strong>{WELCOME.ai.off}</strong><span class="about">{WELCOME.ai.offAbout}</span></span>
        </label>
      </fieldset>
      {#if choices.ai}
        <fieldset class="nested">
          <legend>{WELCOME.ai.which}</legend>
          {#each assistants as option (option.value)}
            <label class="option">
              <input type="radio" name="assistant" checked={choices.assistant === option.value} onchange={() => (choices.assistant = option.value)} />
              <span
                ><strong>{option.label}</strong>{#if option.about}<span class="about">{option.about}</span>{/if}</span
              >
            </label>
          {/each}
        </fieldset>
      {/if}
    {:else}
      <fieldset>
        <legend tabindex="-1" bind:this={heading}>{WELCOME.look.heading}</legend>
        <div class="row" role="radiogroup" aria-label="Light or dark">
          {#each [["system", "Match this computer"], ["light", "Light"], ["dark", "Dark"]] as [value, label] (value)}
            <label class="choice"
              ><input type="radio" name="theme" checked={appearance.theme === value} onchange={() => change("theme", value as Appearance["theme"])} /> {label}</label
            >
          {/each}
        </div>
        <label class="choice">
          <input type="checkbox" checked={appearance.dyslexia} onchange={(event) => change("dyslexia", event.currentTarget.checked)} />
          Dyslexia mode
        </label>
        <div class="row">
          <label for="welcome-text-size">Text size</label>
          <select id="welcome-text-size" value={appearance.textSize} onchange={(event) => change("textSize", Number(event.currentTarget.value) as Appearance["textSize"])}>
            {#each textSizes as size (size)}<option value={size}>{size}%</option>{/each}
          </select>
        </div>
      </fieldset>
      {#if choose}
        <fieldset>
          <legend>{HOME_WORDS.heading}</legend>
          <p class="about">{HOME_WORDS.about}</p>
          <div class="row">
            <span class="home">{homeLine(choices.home)}</span>
            <button class="secondary" onclick={chooseHome}>{choices.home === null ? HOME_WORDS.set : HOME_WORDS.change}</button>
          </div>
        </fieldset>
        <fieldset>
          <legend>{WELCOME.look.tutors}</legend>
          <label class="choice">
            <input
              type="checkbox"
              checked={choices.tutorsWindow}
              aria-describedby="welcome-tutors-about"
              onchange={(event) => (choices.tutorsWindow = event.currentTarget.checked)}
            />
            {TUTORS_WINDOW.label}
          </label>
          <p class="about" id="welcome-tutors-about">{TUTORS_WINDOW.about}</p>
        </fieldset>
      {/if}
      <div class="soon">
        <p><strong>{NETLIFY_COMING_SOON.title}</strong> <span class="badge">{NETLIFY_COMING_SOON.badge}</span></p>
        <p class="about">{NETLIFY_COMING_SOON.about}</p>
      </div>
    {/if}

    <p class="later">{WELCOME.later}</p>
    <div class="actions">
      {#if at < welcomeSteps.length - 1}
        <button class="primary" onclick={() => at++}>{WELCOME.next}</button>
      {:else}
        <button class="primary" disabled={saving} onclick={() => finish(choices)}>{WELCOME.done}</button>
      {/if}
      {#if at > 0}<button class="secondary" onclick={() => at--}>{WELCOME.back}</button>{/if}
      <button class="link" disabled={saving} onclick={() => finish({ ...defaultWelcome })}>{WELCOME.skip}</button>
    </div>
  </section>
</main>

<style>
  .start {
    display: flex;
    justify-content: center;
    align-items: safe center;
    padding: var(--space-8);
    overflow-y: auto;
  }
  .panel {
    width: min(560px, 100%);
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-panel);
    padding: var(--space-10);
    display: grid;
    gap: var(--space-5);
  }
  h1 {
    margin: 0;
    font-size: var(--font-heading);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-heading);
  }
  p {
    margin: 0;
  }
  .lead {
    color: var(--ui-muted);
  }
  .count,
  .later {
    color: var(--ui-muted);
    font-size: var(--font-caption);
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: none;
    display: grid;
    gap: var(--space-3);
  }
  fieldset.nested {
    padding-left: var(--space-5);
    border-left: 2px solid var(--ui-border);
  }
  legend {
    padding: 0 0 var(--space-3);
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  .nested legend {
    font-size: var(--font-label);
  }
  .option {
    display: flex;
    gap: var(--space-3);
    align-items: flex-start;
    min-height: 44px;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    cursor: pointer;
  }
  .option:has(input:checked) {
    border-color: var(--ui-control-border);
    background: var(--ui-raised);
  }
  .option > span {
    display: grid;
    gap: var(--space-1);
  }
  .about {
    color: var(--ui-muted);
    font-size: var(--font-label);
  }
  .choice {
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
    min-height: 44px;
  }
  input[type="radio"],
  input[type="checkbox"] {
    flex: none;
    width: 1.25em;
    height: 1.25em;
    margin: 0;
    accent-color: var(--ui-brand);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-5);
    align-items: center;
  }
  select {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .home {
    flex: 1 1 12rem;
    font-size: var(--font-label);
    overflow-wrap: anywhere;
  }
  .soon {
    display: grid;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border: 1px dashed var(--ui-border);
    border-radius: var(--radius-control);
  }
  .badge {
    margin-left: var(--space-2);
    padding: 0 var(--space-2);
    border-radius: var(--radius-control);
    background: var(--ui-raised);
    color: var(--ui-muted);
    font-size: var(--font-caption);
    font-weight: var(--weight-medium);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
  }
  .primary,
  .secondary {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-3) var(--space-5);
    border-radius: var(--radius-control);
    cursor: pointer;
  }
  .primary {
    font-weight: var(--weight-medium);
    border: none;
    background: var(--ui-brand);
    color: var(--ui-on-brand);
  }
  .primary:hover:not(:disabled) {
    background: var(--ui-brand-hover);
  }
  .primary:active {
    background: var(--ui-brand-pressed);
  }
  .secondary {
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
  }
  .link {
    margin-left: auto;
    min-height: 44px;
    padding: var(--space-2) 0;
    font: inherit;
    font-size: var(--font-label);
    border: none;
    background: none;
    color: var(--ui-muted);
    text-decoration: underline;
    cursor: pointer;
  }
  button:disabled {
    cursor: default;
    color: var(--ui-disabled-ink);
  }
</style>
