<script lang="ts">
  import type { TutorView } from "../../application/ports/authoring.ts";
  import { DEPTH_WORDS, HINT_WORDS, levelWords, limitWords, TUTOR_DEPTHS, TUTOR_HINTS, TUTOR_WORDS, type TutorDepth, type TutorHints } from "../../domain/tutor-limits.ts";
  import TutorCases from "./TutorCases.svelte";
  import TryTutor from "./TryTutor.svelte";
  import type { NodeArrange } from "./node-detail-props.ts";

  interface Props {
    tutor: NonNullable<NodeArrange["tutor"]>;
    /** The place these limits are for: "" is the course. */
    path: string;
    /** Changes with each reading of the course, so the form shows what is there now. */
    reading: unknown;
    /** Shows the plan; nothing changes until it is accepted (ADR 0004). */
    onPropose: NodeArrange["onPropose"];
  }
  let { tutor, path, reading, onPropose }: Props = $props();

  const NONE = "";
  let view = $state<TutorView | null>(null);
  let level = $state(NONE);
  let hints = $state<TutorHints | "">("");
  let depth = $state<TutorDepth | "">("");
  let solutions = $state<string[]>([]);
  $effect(() => {
    void reading;
    const asked = path;
    void tutor.read(asked).then((found) => {
      if (asked !== path) return;
      view = found;
      if (found?.state !== "on") {
        level = NONE;
        hints = asked === "" ? "reviewed" : "";
        return;
      }
      level = found.policy.level;
      hints = asked === "" ? found.policy.hints : (found.own.hints ?? "");
      depth = found.own.depth ?? "";
      solutions = found.steps.filter((step) => step.solution).map((step) => step.file);
    });
  });

  /** Only what allows less than the place above: anything more would be refused. */
  const upTo = <T extends string>(all: readonly T[], most: T) => all.slice(0, all.indexOf(most) + 1);

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (path === "") void onPropose(tutor.plan(level === NONE ? null : { level, hints: hints || "reviewed" }));
    else void onPropose(tutor.planLimit(path, { hints: hints || undefined, depth: depth || undefined, ...(view?.state === "on" && view.steps.length > 0 ? { solutions } : {}) }));
  }
</script>

{#if view !== null && (path === "" || view.state === "on")}
  <section class="tutor" aria-labelledby="tutor-title">
    <form onsubmit={save}>
      <h3 id="tutor-title">{TUTOR_WORDS.heading}</h3>
      {#if path === ""}
        <p class="hint">{TUTOR_WORDS.lead} {TUTOR_WORDS.notYet}</p>
        {#if view.state === "unreadable"}<p class="problem">{view.message}</p>{/if}
        <label>
          Who the course is for
          <select bind:value={level}>
            <option value={NONE}>No AI tutor in this course</option>
            {#each view.levels as known (known.id)}<option value={known.id}>{levelWords(known.id)}: {DEPTH_WORDS[known.depth].toLowerCase()} at most</option>{/each}
          </select>
        </label>
        {#if level !== NONE}
          <label>
            What happens to an answer
            <select bind:value={hints}>
              {#each TUTOR_HINTS as mode (mode)}<option value={mode}>{HINT_WORDS[mode]}</option>{/each}
            </select>
          </label>
        {/if}
      {:else if view.state === "on"}
        <p class="now">Here: {limitWords(view.limit)}.</p>
        <label>
          What happens to an answer
          <select bind:value={hints}>
            <option value="">Same as above it ({HINT_WORDS[view.above.hints].toLowerCase()})</option>
            {#each upTo(TUTOR_HINTS, view.above.hints) as mode (mode)}<option value={mode}>{HINT_WORDS[mode]}</option>{/each}
          </select>
        </label>
        {#if view.above.hints !== "off" && hints !== "off"}
          <label>
            How much it may give away
            <select bind:value={depth}>
              <option value="">Same as above it ({DEPTH_WORDS[view.above.depth].toLowerCase()})</option>
              {#each upTo(TUTOR_DEPTHS, view.above.depth) as most (most)}<option value={most}>{DEPTH_WORDS[most]}</option>{/each}
            </select>
          </label>
        {/if}
        {#if view.steps.length > 0}
          <fieldset>
            <legend>Steps that hold a solution</legend>
            <p class="hint">The tutor never reads these out or gives them away.</p>
            {#each view.steps as step (step.file)}
              <label class="check"><input type="checkbox" value={step.file} bind:group={solutions} /> {step.title}</label>
            {/each}
          </fieldset>
        {/if}
      {/if}
      <div class="actions"><button class="quiet" type="submit">Save what the tutor may do</button></div>
    </form>
    {#if view.state === "on" && tutor.ask}<TryTutor ask={tutor.ask} {path} steps={view.steps} judge={tutor.judge} {onPropose} />{/if}
    {#if path === "" && view.state === "on" && tutor.ask && tutor.cases}<TutorCases cases={tutor.cases} {reading} {onPropose} />{/if}
  </section>
{/if}

<style>
  .tutor {
    margin-top: var(--space-6);
    padding: var(--space-5);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: var(--ui-surface);
    display: grid;
    gap: var(--space-4);
  }
  form {
    display: grid;
    gap: var(--space-3);
  }
  h3 {
    margin: 0;
    font-size: var(--font-section);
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
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-muted);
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
  fieldset {
    margin: 0;
    padding: 0;
    border: none;
    display: grid;
    gap: var(--space-1);
  }
  legend {
    padding: 0;
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .check {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    min-height: 44px;
    font-size: var(--font-body);
    color: var(--ui-ink);
  }
  .check input {
    width: 20px;
    height: 20px;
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
