<script lang="ts">
  import { borrowPlaces, type BorrowPick } from "../../domain/borrow.ts";
  import { labelFor } from "../../domain/course-map.ts";
  import type { LibraryInto } from "../app-props.ts";

  interface Props {
    /** What the lecturer picked so far, in the order picked; where each goes can be changed here. */
    picks: BorrowPick[];
    into: LibraryInto;
    onRemove: (index: number) => void;
    /** Heard once the plan is applied: the lecturer goes back to the course. */
    onDone: () => void;
  }
  let { picks = $bindable(), into, onRemove, onDone }: Props = $props();

  let problems = $state<string[]>([]);
  let failure = $state("");
  let busy = $state(false);

  /** Copies the picks into the course and saves at once, as Changes records it (STU-0459); Changes can put them back. */
  async function insert(event: SubmitEvent) {
    event.preventDefault();
    failure = "";
    busy = true;
    try {
      const planned = await into.plan(picks);
      if (!planned.ok) return void (problems = planned.problems);
      problems = [];
      if (await into.accept(planned.plan)) onDone();
      else failure = "Nothing was copied: the course changed while you were choosing. Try again.";
    } finally {
      busy = false;
    }
  }
</script>

<section class="borrow" aria-labelledby="borrow-title">
  <h2 id="borrow-title">Add to {into.name}</h2>
  <form onsubmit={insert}>
    <ul class="picks" aria-label="What you picked">
      {#each picks as pick, index (index)}
        <li>
          <span class="name">{labelFor(pick.item.kind)}: {pick.item.title}</span>
          <span class="from">from {pick.course.title}</span>
          <label class="week">
            Goes in
            <select bind:value={pick.into}>
              {#each borrowPlaces(into.map, pick.item.kind) as place (place.folder)}<option value={place.folder}>{place.label}</option>{/each}
            </select>
          </label>
          <button type="button" class="quiet" aria-label={`Take ${pick.item.title} out`} onclick={() => onRemove(index)}>Take out</button>
        </li>
      {/each}
    </ul>
    {#each problems as problem (problem)}<p class="problem">{problem}</p>{/each}
    {#if failure}<p class="problem" role="alert">{failure}</p>{/if}
    <p class="hint">
      Studio copies what you pick into this course's folder, numbered as Tutors reads it, and saves it. The original stays as it is, and the two change separately. To take
      something out again, open Changes.
    </p>
    <button class="primary" type="submit" disabled={busy}>Insert into course</button>
  </form>
</section>

<style>
  .borrow {
    margin-top: var(--space-6);
    padding-top: var(--space-6);
    border-top: 1px solid var(--ui-border);
  }
  h2 {
    margin: 0 0 var(--space-3);
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  form {
    display: grid;
    gap: var(--space-3);
  }
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-ink);
  }
  .from,
  .hint {
    color: var(--ui-muted);
  }
  select {
    font: inherit;
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .picks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }
  .picks li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-1) var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
  }
  .picks button {
    grid-column: 2;
    grid-row: 1 / span 3;
    align-self: center;
  }
  .name {
    font-weight: var(--weight-medium);
  }
  .from,
  .hint {
    font-size: var(--font-caption);
  }
  p {
    margin: 0 0 var(--space-2);
  }
  .problem {
    color: var(--ui-danger);
    font-size: var(--font-label);
  }
  button {
    min-height: 44px;
    font: inherit;
    cursor: pointer;
  }
  .primary {
    justify-self: start;
    font-size: var(--font-control);
    font-weight: var(--weight-medium);
    padding: var(--space-3) var(--space-5);
    border: none;
    border-radius: var(--radius-control);
    background: var(--ui-brand);
    color: var(--ui-on-brand);
  }
  .primary:hover {
    background: var(--ui-brand-hover);
  }
  .primary:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .quiet {
    padding: var(--space-2) var(--space-3);
    font-size: var(--font-label);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ui-ink);
  }
  .quiet:hover {
    background: var(--ui-raised);
  }
</style>
