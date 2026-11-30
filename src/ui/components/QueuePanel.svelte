<script lang="ts">
  import { tick } from "svelte";
  import type { CompanionDestination } from "../../application/companion/moments.ts";
  import type { QueuedTask } from "../../application/companion/work-queue.ts";
  import { panelLists, queueCount } from "../../domain/work-queue.ts";
  import QueueTask from "./QueueTask.svelte";

  /**
   * The helper's work queue in a side panel of its own (STU-0433): what is being worked on and what waits,
   * first, then what finished, newest first, each with where it was asked and what can be done about it.
   */
  interface Props {
    tasks: readonly QueuedTask[];
    /** Requests from Studio's other AI buttons in the assistant's one lane (STU-0437). */
    others?: number;
    here: (task: QueuedTask) => boolean;
    canGo: (place: CompanionDestination) => boolean;
    onGo: (place: CompanionDestination) => void;
    onGoTo: (task: QueuedTask) => void;
    onCancel: (id: number) => void;
    onClear: () => void;
    onSeen: () => void;
    onClose: () => void;
  }
  let { tasks, others = 0, here, canGo, onGo, onGoTo, onCancel, onClear, onSeen, onClose }: Props = $props();

  const lists = $derived(panelLists(tasks));
  const going = $derived(lists.going);
  const finished = $derived(lists.finished);
  const count = $derived(queueCount(tasks.map((task) => task.state)));
  const ahead = (task: QueuedTask) => tasks.filter((other) => other.id < task.id && (other.state === "waiting" || other.state === "working")).length;
  // Whatever finished while the panel is open has been seen.
  $effect(() => void (tasks.length > 0 && onSeen()));

  let heading = $state<HTMLElement>();
  $effect(() => void tick().then(() => heading?.focus()));
  function keydown(event: KeyboardEvent) {
    if (event.key === "Escape") onClose();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside class="queue-panel" id="work-queue" aria-labelledby="work-queue-title" onkeydown={keydown}>
  <div class="head">
    <h2 id="work-queue-title" tabindex="-1" bind:this={heading}>Work queue</h2>
    <button class="plain" onclick={onClose}>Close</button>
  </div>
  <p class="count" role="status">{count === "" ? "Nothing waiting or being worked on." : count}</p>
  {#if others > 0}
    <p class="others" role="status">
      {others === 1 ? "1 request from another AI button is" : `${others} requests from other AI buttons are`} in line too. The assistant answers one thing at a time, so each waits its
      turn.
    </p>
  {/if}
  {#if tasks.length === 0}
    <p class="empty">Ask the helper to write or answer something, then carry on: each request waits here with the place you asked from, and writing goes into its own page.</p>
  {/if}
  {#if going.length > 0}
    <section aria-labelledby="queue-going">
      <h3 id="queue-going">Now and next</h3>
      {#each going as task (task.id)}
        <QueueTask {task} ahead={ahead(task)} here={here(task)} {canGo} {onGo} {onGoTo} {onCancel} />
      {/each}
    </section>
  {/if}
  {#if finished.length > 0}
    <section aria-labelledby="queue-finished">
      <div class="head">
        <h3 id="queue-finished">Finished</h3>
        <button class="plain" onclick={onClear}>Clear finished</button>
      </div>
      {#each finished as task (task.id)}
        <QueueTask {task} ahead={0} here={here(task)} {canGo} {onGo} {onGoTo} {onCancel} />
      {/each}
    </section>
  {/if}
</aside>

<style>
  .queue-panel {
    grid-column: 3;
    grid-row: 2;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-5) var(--space-4) calc(var(--studio-note-size) + var(--space-8));
    border-left: 1px solid var(--ui-border);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  /* The course keeps its two columns; the queue docks to the right as a third, as wide as the contents (STU-0433). */
  @media (min-width: 861px) {
    :global(:root:not([data-text-size="175"]):not([data-text-size="200"]) .shell:has(> .queue-panel)) {
      grid-template-columns: var(--studio-sidebar-width) minmax(0, 1fr) var(--studio-sidebar-width);
    }
  }
  @media (min-width: 1401px) {
    :global(.shell:has(> .queue-panel)) {
      grid-template-columns: var(--studio-sidebar-width) minmax(0, 1fr) var(--studio-sidebar-width);
    }
  }
  :global(.shell:has(> .queue-panel) > .start),
  :global(.shell:has(> .queue-panel) > .wide) {
    grid-column: 1 / 3;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-3);
  }
  h2,
  h3 {
    margin: 0;
    font-weight: var(--weight-semibold);
    line-height: var(--leading-heading);
  }
  h2 {
    font-size: var(--font-section);
  }
  h2:focus {
    outline: none;
  }
  h3 {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  section {
    display: grid;
    gap: var(--space-4);
  }
  p {
    margin: 0;
  }
  .count,
  .empty,
  .others {
    color: var(--ui-muted);
    font-size: var(--font-label);
  }
  .plain {
    font: inherit;
    font-size: var(--font-label);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--ui-muted);
    cursor: pointer;
  }
  .plain:hover {
    background: var(--ui-selected);
  }
  /* With one column (a narrow window, or large text) the queue lies over the page from the right instead (WCAG 1.4.10). */
  @media (max-width: 860px) {
    .queue-panel {
      position: fixed;
      inset: 0 0 0 auto;
      z-index: 25;
      width: min(var(--studio-sidebar-width), 100vw);
      box-shadow: var(--studio-overlay-shadow);
    }
  }
  @media (max-width: 1400px) {
    :global(:root[data-text-size="175"]) .queue-panel,
    :global(:root[data-text-size="200"]) .queue-panel {
      position: fixed;
      inset: 0 0 0 auto;
      z-index: 25;
      width: min(var(--studio-sidebar-width), 100vw);
      box-shadow: var(--studio-overlay-shadow);
    }
  }
</style>
