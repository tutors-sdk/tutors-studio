<script lang="ts">
  import { cardTopics, cardWhere, picksAddedLine, picksByTopic, sameCard, type CardPick } from "../../domain/tutors-cards.ts";
  import type { LibraryInto } from "../app-props.ts";

  /**
   * The panel on the left of Your library with a course open (STU-0513 to STU-0515): the Tutors cards picked for that
   * course, under the topic each is going to, each movable to another topic or taken out, and one button that copies
   * their content into the course (STU-0516). Nothing is written to the course until that button is pressed.
   */
  interface Props {
    into: LibraryInto;
    picks: CardPick[];
  }
  let { into, picks = $bindable() }: Props = $props();

  const topics = $derived(cardTopics(into.map));
  const grouped = $derived(picksByTopic(topics, picks));
  let adding = $state(false);
  let said = $state<{ ok: boolean; line: string } | null>(null);

  function move(pick: CardPick, topic: string) {
    picks = picks.map((other) => (sameCard(other.entry, pick.entry) ? { ...other, topic } : other));
  }
  function remove(pick: CardPick) {
    picks = picks.filter((other) => !sameCard(other.entry, pick.entry));
  }
  /** Each pick's content copied into its topic and saved, in course order; one that can't be added stays picked, and adding stops there. */
  async function addAll() {
    if (!into.cards) return;
    adding = true;
    said = null;
    const added: { title: string }[] = [];
    const missing: string[] = [];
    try {
      for (const pick of grouped.flatMap((topic) => topic.picks.map((one) => ({ ...one, title: topic.title })))) {
        const planned = await into.cards(pick.topic, pick.entry);
        if (!planned.ok) return void (said = { ok: false, line: planned.problem });
        if (!(await into.accept(planned.plan)))
          return void (said = { ok: false, line: `${into.name} changed while you were choosing, so ${pick.entry.card.title} wasn't added. Try again.` });
        added.push({ title: pick.title });
        missing.push(...planned.missing.map((path) => `${path} (${pick.entry.card.title})`));
        picks = picks.filter((other) => !sameCard(other.entry, pick.entry));
      }
    } finally {
      adding = false;
      if (added.length > 0) {
        const without = missing.length === 0 ? "" : ` Studio couldn't download ${missing.join(", ")}, so the copies are without ${missing.length === 1 ? "it" : "them"}.`;
        const line = `${picksAddedLine(into.name, added)}${without} To take them out again, open Changes.`;
        said = said === null ? { ok: true, line } : { ok: false, line: `${line} ${said.line}` };
      }
    }
  }
</script>

<aside class="picked" aria-labelledby="picked-cards-title">
  <h2 id="picked-cards-title">Picked for {into.name}</h2>
  {#if topics.length === 0}
    <p class="hint">{into.name} has no topics yet to add a card to.</p>
  {:else if picks.length === 0}
    <p class="hint">Press Pick on a Tutors card. It shows here under the topic it is going to, the first topic until you choose another.</p>
  {:else}
    <ol class="topics">
      {#each grouped as topic (topic.path)}
        <li>
          <h3>{topic.title}</h3>
          <ul class="picks" aria-label={`Going to ${topic.title}`}>
            {#each topic.picks as pick (pick.entry.card.link)}
              <li>
                <span class="title">{pick.entry.card.title}</span>
                <span class="where">{cardWhere(pick.entry)}</span>
                <span class="row">
                  <select
                    aria-label={`Topic for ${pick.entry.card.title}`}
                    value={pick.topic}
                    disabled={adding}
                    onchange={(event) => move(pick, (event.currentTarget as HTMLSelectElement).value)}
                  >
                    {#each topics as choice (choice.path)}<option value={choice.path}>{choice.title}</option>{/each}
                  </select>
                  <button class="quiet" aria-label={`Remove ${pick.entry.card.title}`} disabled={adding} onclick={() => remove(pick)}>Remove</button>
                </span>
              </li>
            {/each}
          </ul>
        </li>
      {/each}
    </ol>
    <button class="primary" disabled={adding || !into.cards} onclick={addAll}>
      {adding ? "Adding…" : `Add ${picks.length} card${picks.length === 1 ? "" : "s"} to ${into.name}`}
    </button>
  {/if}
  {#if said}<p class={said.ok ? "status" : "problem"} role={said.ok ? "status" : "alert"}>{said.line}</p>{/if}
</aside>

<style>
  .picked {
    position: sticky;
    top: 0;
    box-sizing: border-box;
    width: 100%;
    display: grid;
    align-content: start;
    gap: var(--space-3);
    padding: var(--space-5);
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-panel);
  }
  h2 {
    margin: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  h3 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-label);
    font-weight: var(--weight-semibold);
  }
  p {
    margin: 0;
  }
  .hint,
  .status {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .problem {
    font-size: var(--font-label);
    color: var(--ui-danger);
  }
  ol,
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--space-3);
  }
  .picks li {
    display: grid;
    gap: var(--space-1);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
  }
  .title {
    font-weight: var(--weight-medium);
    overflow-wrap: anywhere;
  }
  .where {
    font-size: var(--font-caption);
    color: var(--ui-muted);
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-2);
  }
  select {
    font: inherit;
    font-size: var(--font-label);
    min-height: 44px;
    min-width: 0;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  button {
    min-height: 44px;
    font: inherit;
    cursor: pointer;
  }
  .quiet {
    font-size: var(--font-label);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ui-ink);
  }
  .quiet:hover {
    background: var(--ui-raised);
  }
  .primary {
    justify-self: stretch;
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
</style>
