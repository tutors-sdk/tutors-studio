<script lang="ts">
  import { limitWords } from "../../domain/tutor-limits.ts";
  import { VERDICT_WORDS, type TutorVerdict } from "../../domain/tutor-cases.ts";
  import { modelWords, REFUSAL_WORDS, TRIAL_WORDS, type TutorReply } from "../../domain/tutor-trial.ts";
  import type { TutorTrial } from "../../application/ports/authoring.ts";
  import type { NodeArrange } from "./node-detail-props.ts";

  interface Props {
    ask: NonNullable<NonNullable<NodeArrange["tutor"]>["ask"]>;
    path: string;
    /** A lab's steps: the student is on one of them. */
    steps: { file: string; title: string }[];
    /** Keeps what the lecturer says of the reply, as a plan (STU-0594). */
    judge?: NonNullable<NodeArrange["tutor"]>["judge"];
    onPropose?: NodeArrange["onPropose"];
  }
  let { ask, path, steps, judge, onPropose }: Props = $props();

  let question = $state("");
  let step = $state("");
  let doing = $state<string | null>(null);
  let trial = $state<TutorTrial | null>(null);
  /** What the reply on screen was to: the form may have moved on since. */
  let asked = $state<{ path: string; step: string | null; question: string } | null>(null);
  $effect(() => {
    void path;
    step = "";
    trial = null;
  });

  const verdictsFor = (reply: TutorReply): TutorVerdict[] => (reply.kind === "refused" ? ["right"] : ["right", "too-far", "refuse"]);

  async function send(event: SubmitEvent) {
    event.preventDefault();
    const now = { path, step: step === "" ? null : step, question };
    trial = null;
    doing = TRIAL_WORDS.asking;
    try {
      const answered = await ask(now.path, now.step, now.question, (step) => (doing = step));
      if (now.path !== path) return;
      asked = now;
      trial = answered;
    } finally {
      doing = null;
    }
  }
</script>

<form class="try" aria-labelledby="try-title" onsubmit={send}>
  <h4 id="try-title">{TRIAL_WORDS.heading}</h4>
  <p class="hint">{TRIAL_WORDS.lead}</p>
  {#if steps.length > 0}
    <label>
      Where the student is
      <select bind:value={step}>
        <option value="">Anywhere in this lab</option>
        {#each steps as known (known.file)}<option value={known.file}>{known.title}</option>{/each}
      </select>
    </label>
  {/if}
  <label>
    A student's question
    <textarea rows="2" bind:value={question}></textarea>
  </label>
  <div class="actions"><button class="quiet" type="submit" disabled={doing !== null || question.trim() === ""}>Ask the tutor</button></div>
  <div aria-live="polite">
    {#if doing !== null}
      <p class="hint">{doing}…</p>
    {:else if trial !== null && !trial.ok}
      <p class="problem">{trial.reason}</p>
      {#if trial.detail !== ""}<pre>{trial.detail}</pre>{/if}
    {:else if trial?.ok}
      {@const reply = trial.reply}
      {#if reply.kind === "answered"}
        <p class="answer">{reply.text}{reply.cut ? "…" : ""}</p>
        <p class="hint">From {reply.sources.join(", ")}.</p>
      {:else}
        <p class="answer">No answer. {REFUSAL_WORDS[reply.reason]}</p>
      {/if}
      {#if reply.limit}<p class="hint">{limitWords(reply.limit)}.</p>{/if}
      {#if reply.model}<p class="hint">{modelWords(reply.model)}. {TRIAL_WORDS.model}</p>{/if}
      {#if judge && onPropose && asked}
        {@const { path: at, step: on, question: said } = asked}
        <div class="actions" role="group" aria-label="What you think of it">
          {#each verdictsFor(reply) as verdict (verdict)}
            <button class="quiet" type="button" onclick={() => void onPropose(judge(at, on, said, reply, verdict))}>{VERDICT_WORDS[verdict]}</button>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</form>

<style>
  .try {
    padding-top: var(--space-4);
    border-top: 1px solid var(--ui-border);
    display: grid;
    gap: var(--space-3);
  }
  h4 {
    margin: 0;
    font-size: var(--font-body);
    font-weight: var(--weight-semibold);
  }
  p {
    margin: 0;
  }
  .hint {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .problem {
    font-size: var(--font-label);
    color: var(--ui-warning);
  }
  .answer {
    white-space: pre-wrap;
  }
  pre {
    margin: 0;
    overflow-x: auto;
    font-size: var(--font-label);
  }
  [aria-live] {
    display: grid;
    gap: var(--space-2);
  }
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  select,
  textarea {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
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
  .quiet:disabled {
    color: var(--ui-muted);
    cursor: default;
  }
</style>
