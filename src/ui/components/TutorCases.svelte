<script lang="ts">
  import { caseKey, CASES_WORDS, expectWords, mistakeWords, type TutorCase, type TutorCasesRun } from "../../domain/tutor-cases.ts";
  import { modelWords } from "../../domain/tutor-trial.ts";
  import type { NodeArrange } from "./node-detail-props.ts";

  interface Props {
    cases: NonNullable<NonNullable<NodeArrange["tutor"]>["cases"]>;
    /** Changes with each reading of the course, so the list shows what is kept now. */
    reading: unknown;
    onPropose: NodeArrange["onPropose"];
  }
  let { cases, reading, onPropose }: Props = $props();

  let kept = $state<TutorCase[]>([]);
  let problem = $state<string | null>(null);
  let doing = $state<string | null>(null);
  let run = $state<TutorCasesRun | null>(null);
  $effect(() => {
    void reading;
    void cases.read().then((read) => {
      kept = read.ok ? read.cases : [];
      problem = read.ok ? null : read.message;
    });
  });
  const outcomes = $derived(new Map((run?.results ?? []).map((result) => [caseKey(result.case), result])));
  const wrong = $derived((run?.results ?? []).filter((result) => result.mistakes.length > 0).length);

  async function again() {
    problem = null;
    run = null;
    doing = "";
    try {
      const outcome = await cases.run((step) => (doing = step));
      if (outcome.ok) run = outcome;
      else problem = outcome.reason;
    } finally {
      doing = null;
    }
  }
</script>

{#if kept.length > 0 || problem !== null}
  <section class="cases" aria-labelledby="cases-title">
    <h4 id="cases-title">{CASES_WORDS.heading}</h4>
    <p class="hint">{CASES_WORDS.lead}</p>
    <ul>
      {#each kept as known (caseKey(known))}
        {@const result = outcomes.get(caseKey(known))}
        <li>
          <div>
            <p>{known.question}</p>
            <p class="hint">{known.where === "" ? "The course" : known.where}. {expectWords(known)}.</p>
            {#if result?.mistakes.length === 0}<p class="right">Right</p>{/if}
            {#each result?.mistakes ?? [] as mistake (mistake)}<p class="problem">{result!.drifted ? "New: " : ""}{mistakeWords(mistake, result!)}</p>{/each}
          </div>
          <button class="quiet" type="button" aria-label={`Remove "${known.question}"`} onclick={() => void onPropose(cases.remove(caseKey(known)))}>Remove</button>
        </li>
      {/each}
    </ul>
    {#if kept.length > 0}<div><button class="quiet" type="button" disabled={doing !== null} onclick={again}>Ask them all again</button></div>{/if}
    <div aria-live="polite">
      {#if doing}<p class="hint">{doing}…</p>{/if}
      {#if problem !== null}<p class="problem">{problem}</p>{/if}
      {#if run !== null}
        <p>{wrong === 0 ? `All ${run.results.length} came out as you said.` : `${wrong} of ${run.results.length} didn't come out as you said.`}</p>
        {#if run.model}<p class="hint">{modelWords(run.model)}{run.before === null ? "" : `. Last time it was ${run.before}`}.</p>{/if}
      {/if}
    </div>
  </section>
{/if}

<style>
  .cases {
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
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: var(--space-3);
  }
  li {
    display: flex;
    justify-content: space-between;
    align-items: start;
    gap: var(--space-3);
  }
  .hint {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .right {
    font-size: var(--font-label);
    color: var(--ui-success);
  }
  .problem {
    font-size: var(--font-label);
    color: var(--ui-warning);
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
