<script lang="ts">
  import type { CompanionDestination } from "../../application/companion/moments.ts";
  import type { QueuedTask } from "../../application/companion/work-queue.ts";
  import { placeLine, stateLine } from "../../domain/work-queue.ts";

  /** One task in the helper's queue (ADR 0076): what was asked, where, and how it stands, with what can be done about it. */
  interface Props {
    task: QueuedTask;
    /** How many tasks are ahead of it while it waits. */
    ahead: number;
    /** Whether it was asked from the screen on now. */
    here: boolean;
    canGo: (place: CompanionDestination) => boolean;
    onGo: (place: CompanionDestination) => void;
    onGoTo: (task: QueuedTask) => void;
    onCancel: (id: number) => void;
  }
  let { task, ahead, here, canGo, onGo, onGoTo, onCancel }: Props = $props();
  const copy = (words: string) => void navigator.clipboard?.writeText(words).catch(() => undefined);
</script>

<article class="task" aria-label={task.request}>
  <p class="asked">{task.request}</p>
  <p class="place">{task.kind === "write" ? "Writing in" : "Asked from"} {placeLine(task.place)}</p>
  <div class="answer">
    {#if task.state === "done" && task.answer}
      {#if task.answer.text}<p>{task.answer.text}</p>{/if}
      {#if task.answer.problem}<p class="problem">{task.answer.problem}</p>{/if}
      {#if task.answer.action && here && canGo(task.answer.action.goes)}
        <button class="quiet" onclick={() => onGo(task.answer!.action!.goes)}>{task.answer.action.label}</button>
      {/if}
    {:else if task.state === "done"}
      <p>{task.said}</p>
    {:else if task.state === "failed"}
      <p class="problem">{task.said}</p>
      {#if task.markdown !== null}
        <pre class="kept">{task.markdown}</pre>
        <button class="quiet" onclick={() => copy(task.markdown!)}>Copy the writing</button>
      {/if}
    {:else}
      <p class="waiting" role={task.state === "working" ? "status" : undefined}>{stateLine(task.state, ahead)}</p>
    {/if}
    {#if task.state === "waiting"}
      <button class="plain" onclick={() => onCancel(task.id)}>Take it out of the queue</button>
    {/if}
    {#if task.state !== "cancelled" && !here && task.place.courseKey !== null}
      <button class="quiet" onclick={() => onGoTo(task)}>{task.state === "ready" ? "Go there and put it in" : "Go there"}</button>
    {/if}
  </div>
</article>

<style>
  p {
    margin: 0;
  }
  .task {
    display: grid;
    gap: var(--space-1);
  }
  .asked {
    justify-self: end;
    max-width: 85%;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-card);
    background: var(--ui-selected);
  }
  .place {
    justify-self: end;
    text-align: right;
    color: var(--ui-muted);
    font-size: var(--font-caption);
  }
  .answer {
    display: grid;
    gap: var(--space-2);
    justify-items: start;
  }
  .problem,
  .waiting {
    color: var(--ui-muted);
    font-size: var(--font-label);
  }
  .kept {
    max-height: 8rem;
    overflow: auto;
    margin: 0;
    padding: var(--space-2);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    font-size: var(--font-caption);
    white-space: pre-wrap;
  }
  .quiet,
  .plain {
    font: inherit;
    font-size: var(--font-label);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-control);
    color: var(--ui-ink);
    cursor: pointer;
  }
  .quiet {
    border: 1px solid var(--ui-control-border);
    background: transparent;
  }
  .plain {
    border: none;
    background: none;
    color: var(--ui-muted);
  }
  .quiet:hover,
  .plain:hover {
    background: var(--ui-selected);
  }
</style>
