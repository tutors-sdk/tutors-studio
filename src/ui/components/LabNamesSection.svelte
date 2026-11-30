<script lang="ts">
  import type { ArrangePlan } from "../../application/ports/authoring.ts";
  import type { Plan } from "../../domain/plan.ts";
  import { labNameWords } from "../../domain/compose.ts";

  interface Props {
    /** The open course's name. */
    name: string;
    /** The plan that renames its labs in lab-… folders to Tutors' book-… (STU-0457, STU-0458). Nothing is written. */
    plan: () => Promise<ArrangePlan>;
    /** Applies the plan the lecturer accepted. */
    accept: (plan: Plan) => Promise<boolean>;
  }
  let { name, plan, accept }: Props = $props();

  let found = $state<Plan | null>(null);
  let said = $state("");
  $effect(() => void plan().then((planned) => (found = planned.ok ? planned.plan : null)));

  async function rename() {
    if (found === null) return;
    const accepted = found;
    said = (await accept(accepted)) ? `Done: ${accepted.summary}.` : `Nothing changed: ${accepted.summary.toLowerCase()} couldn't be done.`;
    found = null;
  }
</script>

{#if found || said}
  <fieldset>
    <legend>Lab folders in {name}</legend>
    {#if found}
      <p class="help">{labNameWords.notice(found.ops.length)}</p>
      <ul class="renames">
        {#each found.ops as op (op.op === "move" ? op.from : op.path)}<li>{op.op === "move" ? `${op.from} becomes ${op.to}` : op.path}</li>{/each}
      </ul>
      <div class="row"><button class="quiet" onclick={rename}>{labNameWords.action(found.ops.length)}</button></div>
    {/if}
    {#if said}<p class="help" role="status">{said}</p>{/if}
  </fieldset>
{/if}

<style>
  fieldset {
    margin: 0;
    padding: var(--space-5);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: var(--ui-surface);
    display: grid;
    gap: var(--space-3);
  }
  legend {
    float: left;
    width: 100%;
    padding: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  p {
    margin: 0;
  }
  .help {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .renames {
    margin: 0;
    padding-left: var(--space-5);
    font-family: var(--studio-editor-font);
    font-size: var(--font-label);
  }
  .row {
    display: flex;
    gap: var(--space-3);
    align-items: center;
    flex-wrap: wrap;
  }
</style>
