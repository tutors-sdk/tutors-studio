<script lang="ts">
  import { untrack } from "svelte";
  import LeaveUnsaved from "./LeaveUnsaved.svelte";
  import { cardWords, NOTE_HOLDERS } from "../../domain/card-page.ts";
  import type { OpenedPage, PagePlan } from "../../application/ports/authoring.ts";
  import type { Plan } from "../../domain/plan.ts";

  /**
   * A card page (STU-0470): the .md file Tutors reads only for its folder's card. The lecturer edits the card's
   * title and the line under it; writing below that, which students never see, can move into a note (STU-0472).
   */
  interface Props {
    opened: OpenedPage & { card: NonNullable<OpenedPage["card"]> };
    onPlan: (title: string, summary: string, moveRest: boolean) => Promise<PagePlan>;
    onAccept: (plan: Plan) => void;
    onClose: () => void;
    /** Advanced mode: open the same file in the markdown editor. */
    onSource?: () => void;
  }
  let { opened, onPlan, onAccept, onClose, onSource }: Props = $props();

  const card = $derived(opened.card);
  const movable = $derived(card.rest !== "" && NOTE_HOLDERS.includes(card.kind));
  // The editor is opened afresh for each page, so the fields start from the card as it was read.
  let title = $state(untrack(() => opened.card.title));
  let summary = $state(untrack(() => opened.card.summary));
  let moveRest = $state(true);
  let plan = $state<Plan | null>(null);
  let problem = $state("");
  let leaving = $state<(() => void) | null>(null);

  const changed = $derived(title !== card.title || summary !== card.summary || (movable && moveRest));
  const leave = (go: () => void) => (changed ? (leaving = go) : go());
  const edited = () => ((plan = null), (problem = ""));

  async function save() {
    const result = await onPlan(title, summary, movable && moveRest);
    if (result.ok) plan = result.plan;
    else problem = result.message;
  }
</script>

<section class="editor" aria-labelledby="card-title">
  <header>
    <div>
      <h2 id="card-title">{card.title || "Card"}</h2>
      <p class="hint">{cardWords.hint(card.kind)}</p>
    </div>
    <div class="actions">
      <span class="status" class:unsaved={changed} role="status">{changed ? "Unsaved changes" : "Saved on your computer"}</span>
      <button class={plan ? "quiet" : "primary"} disabled={!changed || plan !== null} onclick={save}>Save</button>
      {#if onSource}<button class="quiet" onclick={() => leave(onSource)}>Edit the markdown</button>{/if}
      <button class="quiet" onclick={() => leave(onClose)}>Close</button>
    </div>
  </header>

  {#if leaving}
    {@const go = leaving}
    <LeaveUnsaved onSave={() => ((leaving = null), void save())} onDiscard={() => ((leaving = null), go())} onKeep={() => (leaving = null)} />
  {/if}
  {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  {#if plan}
    {@const accepted = plan}
    <div class="plan" role="group" aria-labelledby="card-plan">
      <h3 id="card-plan">Before anything changes</h3>
      <p>Studio will {accepted.summary.charAt(0).toLowerCase()}{accepted.summary.slice(1)}. Nothing else is touched.</p>
      <div class="actions">
        <button class="primary" onclick={() => onAccept(accepted)}>Save the card</button>
        <button class="quiet" onclick={() => (plan = null)}>Keep writing</button>
      </div>
    </div>
  {/if}

  <label>
    Title
    <input bind:value={title} oninput={edited} />
  </label>
  <label>
    The line under the title
    <input bind:value={summary} oninput={edited} />
  </label>

  {#if card.rest !== ""}
    <div class="rest" role="group" aria-labelledby="card-rest">
      <h3 id="card-rest">{cardWords.restHeading}</h3>
      <p>{cardWords.restHidden}</p>
      <pre>{card.rest}</pre>
      {#if movable}
        <label class="choice"><input type="checkbox" bind:checked={moveRest} onchange={edited} /> {cardWords.move(card.kind)}</label>
      {:else}
        <p class="hint">{cardWords.keep}</p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    max-width: var(--reading-width);
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--space-4);
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
    font-size: var(--font-heading);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-heading);
  }
  h3 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  p {
    margin: 0;
  }
  .status {
    align-self: center;
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .status.unsaved {
    color: var(--ui-warning);
  }
  .hint {
    color: var(--ui-muted);
    font-size: var(--font-label);
  }
  .actions {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  .plan .actions {
    margin-top: var(--space-3);
  }
  .plan,
  .rest {
    padding: var(--space-4);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: var(--ui-surface);
  }
  .plan {
    border-color: var(--ui-brand);
  }
  .problem {
    color: var(--ui-danger);
  }
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  label.choice {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-3);
    min-height: 44px;
    color: var(--ui-ink);
    font-size: var(--font-control);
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
  pre {
    margin: var(--space-3) 0 0;
    max-height: 16rem;
    overflow: auto;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-control);
    background: var(--ui-raised);
    font-family: var(--studio-editor-font);
    font-size: var(--font-label);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .quiet,
  .primary {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-control);
    cursor: pointer;
  }
  .quiet {
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
  }
  .quiet:hover {
    background: var(--ui-selected);
  }
  .primary {
    border: none;
    background: var(--ui-brand);
    color: var(--ui-on-brand);
  }
  .primary:hover:not(:disabled) {
    background: var(--ui-brand-hover);
  }
  .primary:disabled {
    background: var(--ui-raised);
    color: var(--ui-disabled-ink);
    cursor: default;
  }
</style>
