<script lang="ts">
  import type { ArrangePlan } from "../../application/ports/authoring.ts";
  import type { Plan } from "../../domain/plan.ts";

  interface Props {
    /** Every file in the course's bin, by path. */
    onContents: () => Promise<string[]>;
    /** The plan that deletes them; nothing is deleted until it is accepted. */
    onPlan: () => Promise<ArrangePlan>;
    onAccept: (plan: Plan) => Promise<void>;
    showFileNames: boolean;
  }
  let { onContents, onPlan, onAccept, showFileNames }: Props = $props();

  let contents = $state<string[] | null>(null);
  let proposal = $state<ArrangePlan | null>(null);
  const look = async () => (contents = await onContents());
  $effect(() => {
    void look();
  });

  async function propose() {
    proposal = await onPlan();
  }
  async function accept(plan: Plan) {
    proposal = null;
    await onAccept(plan);
    await look();
  }
</script>

<!-- Emptying the bin is the one change Studio can't put back, so it is shown, and said, before anything goes (ADR 0074). -->
<section class="bin" aria-labelledby="bin-title">
  <h3 id="bin-title">The bin</h3>
  {#if contents === null}
    <p class="muted">Looking in the bin…</p>
  {:else if contents.length === 0}
    <p class="muted">The bin is empty. Whatever you remove goes here first, in the course folder, where students never see it.</p>
  {:else}
    <p>
      {contents.length === 1 ? "1 file" : `${contents.length} files`} you removed are kept in the course folder, left out of publishing and out of git. Put a change back to restore one,
      or empty the bin to delete them for good.
    </p>
    {#if proposal === null}
      <div class="actions"><button class="quiet" onclick={propose}>Empty the bin…</button></div>
    {:else if proposal.ok}
      {@const plan = proposal.plan}
      <div class="plan" role="dialog" aria-modal="false" aria-labelledby="empty-title">
        <h4 id="empty-title">{plan.summary}</h4>
        {#each proposal.notes as note, i (i)}<p class="warning">{note}</p>{/each}
        {#if showFileNames}
          <ul class="files">
            {#each contents as path (path)}<li><code>{path}</code></li>{/each}
          </ul>
        {/if}
        <div class="actions">
          <button class="danger" onclick={() => accept(plan)}>Delete them for good</button>
          <button class="quiet" onclick={() => (proposal = null)}>Keep them</button>
        </div>
      </div>
    {:else}
      <p class="muted" role="status">{proposal.message}</p>
    {/if}
  {/if}
</section>

<style>
  .bin {
    display: grid;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--ui-border);
  }
  h3,
  h4 {
    margin: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  p {
    margin: 0;
  }
  .muted {
    color: var(--ui-muted);
  }
  .plan {
    padding: var(--space-4);
    border: 1px solid var(--ui-danger);
    border-radius: var(--radius-card);
    display: grid;
    gap: var(--space-3);
  }
  .warning {
    color: var(--ui-danger);
  }
  .files {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--font-caption);
  }
  .actions {
    display: flex;
    gap: var(--space-2);
  }
  .danger {
    color: var(--ui-danger);
    border-color: var(--ui-danger);
  }
</style>
