<script lang="ts">
  import { tick } from "svelte";
  import type { CompanionDestination, Moment, Pose } from "../../application/companion/moments.ts";
  import type { QueuedTask } from "../../application/companion/work-queue.ts";
  import { queueCount } from "../../domain/work-queue.ts";
  import PaperNote from "./PaperNote.svelte";
  import QueueTask from "./QueueTask.svelte";
  import QueuePanel from "./QueuePanel.svelte";

  interface Props {
    moment: Moment | null;
    hidden: boolean;
    /** Who answers: the assistant's name, or null for Studio's guide. */
    assistantName: string | null;
    /**
     * The helper's queue (ADR 0076): its tasks, oldest first; asking and writing add to it and return at once,
     * so the lecturer can go to another screen while the work goes on. `here` says whether a task was asked
     * from the screen on now; `goTo` takes the lecturer back to where it was asked.
     */
    queue: {
      tasks: readonly QueuedTask[];
      ask: (question: string) => void;
      write: (request: string) => void;
      cancel: (id: number) => void;
      clear: () => void;
      here: (task: QueuedTask) => boolean;
      goTo: (task: QueuedTask) => void;
      /** Tasks finished since the lecturer last looked, and marking them all seen. */
      fresh: number;
      seeAll: () => void;
      /** Whether the side panel is open (STU-0433), and opening or closing it. */
      shown: boolean;
      show: (open: boolean) => void;
      /** Requests from Studio's other AI buttons waiting in the assistant's one lane, or being answered (STU-0437). */
      others: number;
    };
    /** Whether a destination exists on this screen: with no course open, only Settings does. */
    canGo: (place: CompanionDestination) => boolean;
    onGo: (place: CompanionDestination) => void;
    onDismiss: () => void;
    onHide: (hidden: boolean) => void;
    /** The page open in an editor, when one is (ADR 0075): the helper offers to write into it. `needs` says why it can't, when no assistant is chosen. */
    page?: { title: string; needs: string | null } | null;
  }
  let { moment, hidden, assistantName, queue, canGo, onGo, onDismiss, onHide, page = null }: Props = $props();

  const starters = ["How do I add my slides?", "How do I publish this?", "Will this change my course?"];
  /** What a lecturer with a skeleton open most often wants written (STU-0388). */
  const writeStarters = ["Fill in each heading", "Write an introduction", "Add a short summary at the end"];
  const writes = $derived(page !== null && page.needs === null);

  let open = $state(false);
  let question = $state("");
  let input = $state<HTMLInputElement>();
  let opener = $state<HTMLButtonElement>();
  let log = $state<HTMLElement>();

  const finished = (task: QueuedTask) => task.state === "done" || task.state === "failed";
  const tasks = $derived(queue.tasks);
  const working = $derived(tasks.some((task) => task.state === "working"));
  const fresh = $derived(open ? 0 : queue.fresh);
  const count = $derived(
    queueCount(
      tasks.map((task) => task.state),
      fresh,
    ),
  );
  const pose = $derived<Pose>(working ? "thinking" : open ? "idle" : (moment?.pose ?? "idle"));
  const speaking = $derived(!open && moment !== null);
  $effect(() => {
    if (open && tasks.length > 0) queue.seeAll();
  });
  /** How many waiting tasks are ahead of this one. */
  const ahead = (task: QueuedTask) => tasks.filter((other) => other.id < task.id && (other.state === "waiting" || other.state === "working")).length;

  async function toggle() {
    open = !open;
    if (open) {
      onDismiss();
      await tick();
      log?.scrollTo({ top: log.scrollHeight });
      input?.focus();
    }
  }
  function close() {
    open = false;
    opener?.focus();
  }
  async function submit(text: string, writing = false) {
    const asked = text.trim();
    if (asked === "") return;
    question = "";
    if (writing && page) queue.write(asked);
    else queue.ask(asked);
    await tick();
    log?.scrollTo({ top: log.scrollHeight });
    input?.focus();
  }
  function go(place: CompanionDestination) {
    open = false;
    onGo(place);
  }
  function goTo(task: QueuedTask) {
    open = false;
    queue.goTo(task);
  }
  function keydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    if (open) close();
    else if (moment) onDismiss();
  }
</script>

<svelte:window onkeydown={keydown} />

<!-- The queue's own side panel, beside the course (STU-0433); with the helper, it isn't there while AI assistance is off. -->
{#if queue.shown}
  <QueuePanel
    tasks={queue.tasks}
    others={queue.others}
    here={queue.here}
    {canGo}
    onGo={go}
    onGoTo={goTo}
    onCancel={queue.cancel}
    onClear={queue.clear}
    onSeen={queue.seeAll}
    onClose={() => queue.show(false)}
  />
{/if}

{#if hidden}
  <button class="bring-back" onclick={() => onHide(false)}>
    <span class="mini"><PaperNote /></span>
    Show helper{count ? ` (${count})` : ""}
  </button>
{:else}
  <aside class="companion" aria-label="Studio helper">
    {#if open}
      <div class="panel" role="group" aria-labelledby="helper-title">
        <div class="panel-head">
          <h2 id="helper-title">{writes && page ? `What should I write in ${page.title}?` : "What can I help with?"}</h2>
          <button class="plain" onclick={close}>Close</button>
        </div>
        {#if count || (tasks.length > 0 && !queue.shown)}
          <p class="count" role="status">
            {count ? `Your queue: ${count}` : ""}
            {#if !queue.shown}<button class="link" onclick={() => queue.show(true)}>Show the work queue</button>{/if}
          </p>
        {/if}
        <div class="log" bind:this={log} aria-live="polite">
          {#if tasks.length === 0}
            {#if page && page.needs !== null}<p class="problem">{page.needs}</p>{/if}
            <div class="starters">
              {#if writes}
                {#each writeStarters as starter (starter)}
                  <button class="starter" onclick={() => submit(starter, true)}>{starter}</button>
                {/each}
              {:else}
                {#each starters as starter (starter)}
                  <button class="starter" onclick={() => submit(starter)}>{starter}</button>
                {/each}
              {/if}
            </div>
          {/if}
          {#each tasks as task (task.id)}
            <QueueTask {task} ahead={ahead(task)} here={queue.here(task)} {canGo} onGo={go} onGoTo={goTo} onCancel={queue.cancel} />
          {/each}
        </div>
        <form
          onsubmit={(event) => {
            event.preventDefault();
            void submit(question, writes);
          }}
        >
          <label class="sr" for="helper-question">{writes ? "What to write, or a question" : "Your question"}</label>
          <input id="helper-question" bind:this={input} bind:value={question} placeholder={writes ? "Say what to write, or ask a question" : "Ask a question"} autocomplete="off" />
          {#if writes}
            <button class="quiet" disabled={question.trim() === ""}>Write it in the page</button>
            <button type="button" class="plain" disabled={question.trim() === ""} onclick={() => void submit(question)}>Ask</button>
          {:else}
            <button class="quiet" disabled={question.trim() === ""}>Ask</button>
          {/if}
        </form>
        <div class="panel-foot">
          <span
            >{tasks.length > 0
              ? "Go anywhere while it works."
              : writes
                ? "Writes into the page you have open. Nothing is saved until you Save."
                : assistantName === null
                  ? "Answers from Studio's guide"
                  : `Answers from ${assistantName}`}</span
          >
          {#if tasks.some((task) => finished(task) || task.state === "cancelled")}
            <button class="plain" onclick={queue.clear}>Clear finished</button>
          {/if}
          <button class="plain" onclick={() => onHide(true)}>Hide helper</button>
        </div>
      </div>
    {:else if moment}
      <div class="bubble" role="status">
        <p>{moment.text}</p>
        <div class="bubble-actions">
          {#if moment.action && canGo(moment.action.goes)}
            <button class="quiet" onclick={() => go(moment!.action!.goes)}>{moment.action.label}</button>
          {/if}
          <button class="plain" onclick={onDismiss}>Not now</button>
          <button class="plain" onclick={() => onHide(true)}>Hide helper</button>
        </div>
      </div>
    {:else if count && !queue.shown}
      <button class="queue-pill" onclick={() => queue.show(true)} aria-label={`Your queue: ${count}. Show the work queue`}>{count}</button>
    {/if}
    {#key speaking}
      <button class="note" class:speaking bind:this={opener} aria-expanded={open} aria-label={open ? "Close helper" : "Ask the helper a question"} onclick={toggle}>
        <PaperNote {pose} />
      </button>
    {/key}
  </aside>
{/if}

<style>
  .companion {
    position: fixed;
    right: var(--space-5);
    bottom: var(--studio-companion-bottom, var(--space-4));
    z-index: 20;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--space-3);
    max-width: min(26rem, calc(100vw - var(--space-8)));
    pointer-events: none;
  }
  .companion > * {
    pointer-events: auto;
  }
  .note {
    width: var(--studio-note-size);
    height: var(--studio-note-size);
    padding: var(--space-1);
    border: none;
    border-radius: var(--radius-card);
    background: transparent;
    cursor: pointer;
    transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
  }
  .note:hover {
    transform: translateY(-3px) rotate(-3deg);
  }
  .note.speaking {
    animation: arrive 320ms cubic-bezier(0.16, 1, 0.3, 1);
  }
  @keyframes arrive {
    from {
      transform: translateY(10px) rotate(6deg);
    }
  }
  .bubble,
  .panel {
    background: var(--ui-surface);
    color: var(--ui-ink);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-panel);
    box-shadow: var(--studio-overlay-shadow);
  }
  .bubble {
    position: relative;
    box-sizing: border-box;
    /* Grows with the text size, so 200% text doesn't leave one word on a line (STU-0219). */
    width: min(calc(14rem * var(--studio-scale, 1) * var(--studio-type-boost, 1)), calc(100vw - var(--space-8)));
    padding: var(--space-4);
    animation: rise 180ms ease-out;
  }
  .bubble::after {
    content: "";
    position: absolute;
    right: var(--space-8);
    bottom: -7px;
    width: 12px;
    height: 12px;
    background: var(--ui-surface);
    border-right: 1px solid var(--ui-border);
    border-bottom: 1px solid var(--ui-border);
    transform: rotate(45deg);
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  p {
    margin: 0;
  }
  .bubble-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1) var(--space-3);
    margin-top: var(--space-2);
  }
  .panel {
    display: flex;
    flex-direction: column;
    width: min(26rem, calc(100vw - var(--space-8)));
    max-height: min(32rem, calc(100vh - var(--studio-note-size) - var(--space-12)));
    padding: var(--space-4);
    gap: var(--space-3);
  }
  .panel-head,
  .panel-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-3);
  }
  h2 {
    margin: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-heading);
  }
  .panel-foot {
    flex-wrap: wrap;
  }
  .panel-foot .plain {
    white-space: nowrap;
  }
  .panel-foot span {
    color: var(--ui-muted);
    font-size: var(--font-caption);
  }
  .log {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .starters {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .starter {
    font: inherit;
    font-size: var(--font-label);
    text-align: left;
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ui-ink);
    cursor: pointer;
  }
  .starter:hover,
  .quiet:hover:not(:disabled),
  .plain:hover {
    background: var(--ui-selected);
  }

  .count {
    color: var(--ui-muted);
    font-size: var(--font-caption);
  }

  .queue-pill {
    font: inherit;
    font-size: var(--font-label);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
    box-shadow: var(--studio-overlay-shadow);
    cursor: pointer;
  }
  .link {
    font: inherit;
    padding: 0;
    margin-left: var(--space-2);
    border: none;
    background: none;
    color: var(--ui-ink);
    text-decoration: underline;
    cursor: pointer;
  }
  .queue-pill:hover {
    background: var(--ui-selected);
  }
  .problem {
    color: var(--ui-muted);
    font-size: var(--font-label);
  }
  form {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  input {
    flex: 1 1 12rem;
    min-width: 0;
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  input::placeholder {
    color: var(--ui-muted);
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
  .quiet:disabled {
    color: var(--ui-disabled-ink);
    cursor: default;
  }
  .plain {
    border: none;
    background: none;
    color: var(--ui-muted);
  }
  .bring-back {
    position: fixed;
    right: var(--space-5);
    bottom: var(--studio-companion-bottom, var(--space-4));
    z-index: 20;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font: inherit;
    font-size: var(--font-label);
    min-height: 44px;
    padding: var(--space-1) var(--space-3) var(--space-1) var(--space-2);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
    cursor: pointer;
  }
  .mini {
    width: 28px;
    height: 28px;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
