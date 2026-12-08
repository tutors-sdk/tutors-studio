<script lang="ts">
  import { COURSE_LINKS, SETTINGS_WORDS, llmWhenOn, type CourseSettings } from "../../domain/course-settings.ts";

  interface Props {
    /** Reads the course's links and settings (STU-0535); read again whenever `reading` changes. */
    read: () => Promise<CourseSettings>;
    /** Changes with each reading of the course, so the form shows what is there now. */
    reading: unknown;
    /** Asks for the plan; nothing changes until it is accepted (STU-0535 to STU-0538). */
    onSave: (wanted: CourseSettings) => void;
  }
  let { read, reading, onSave }: Props = $props();

  let now = $state<CourseSettings | null>(null);
  let links = $state<Record<string, string>>({});
  let lightbox = $state(false);
  let llm = $state(false);
  let parent = $state("");
  $effect(() => {
    void reading;
    void read().then((found) => {
      now = found;
      links = { ...found.links };
      lightbox = found.lightboxPdf;
      llm = found.llm > 0;
      parent = found.parent === "" ? "" : `https://tutors.dev/${found.parent}`;
    });
  });

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (now === null) return;
    onSave({ links: { ...now.links, ...links }, lightboxPdf: lightbox, llm: llm ? llmWhenOn(now.llm) : 0, parent });
  }
</script>

{#if now}
  <form class="settings" aria-labelledby="settings-title" onsubmit={save}>
    <h3 id="settings-title">{SETTINGS_WORDS.heading}</h3>
    <p class="hint">{SETTINGS_WORDS.linksLead}</p>
    {#each COURSE_LINKS as link (link.key)}
      <label>
        {link.word}
        <input bind:value={links[link.key]} inputmode="url" placeholder="https://…" />
        {#if link.hint}<span class="hint">{link.hint}</span>{/if}
      </label>
    {/each}
    <details>
      <summary>{SETTINGS_WORDS.more}</summary>
      <div class="more">
        <label class="check">
          <input type="checkbox" bind:checked={lightbox} />
          <span>{SETTINGS_WORDS.lightbox}<span class="hint">{SETTINGS_WORDS.lightboxHint}</span></span>
        </label>
        <label class="check">
          <input type="checkbox" bind:checked={llm} />
          <span>{SETTINGS_WORDS.llm}<span class="hint">{SETTINGS_WORDS.llmHint}</span></span>
        </label>
        <label>
          {SETTINGS_WORDS.parent}
          <input bind:value={parent} inputmode="url" placeholder="https://tutors.dev/course/…" />
          <span class="hint">{SETTINGS_WORDS.parentHint}</span>
        </label>
      </div>
    </details>
    <div class="actions"><button class="quiet" type="submit">{SETTINGS_WORDS.save}</button></div>
  </form>
{/if}

<style>
  .settings {
    margin-top: var(--space-6);
    padding: var(--space-5);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: var(--ui-surface);
    display: grid;
    gap: var(--space-3);
  }
  h3 {
    margin: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  input:not([type="checkbox"]) {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .check {
    display: flex;
    gap: var(--space-2);
    align-items: start;
    color: var(--ui-ink);
  }
  .check input {
    margin-top: var(--space-1);
  }
  .hint {
    display: block;
    margin: 0;
    font-size: var(--font-caption);
    color: var(--ui-muted);
  }
  summary {
    cursor: pointer;
    font-size: var(--font-label);
    color: var(--ui-ink);
  }
  .more {
    display: grid;
    gap: var(--space-3);
    margin-top: var(--space-3);
  }
  .actions {
    display: flex;
  }
  .quiet {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-control);
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
    cursor: pointer;
  }
</style>
