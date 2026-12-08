<script lang="ts">
  import {
    CARD_SIZES,
    cardCounts,
    cardCountsLine,
    cardIndex,
    cardsCount,
    cardWhere,
    findCards,
    type CardEntry,
    type CardSize,
    type TutorsCards,
  } from "../../domain/tutors-cards.ts";
  import type { Plan } from "../../domain/plan.ts";
  import type { TopicCards } from "./node-detail-props.ts";

  interface Props {
    cards: TopicCards;
    /** Saves an accepted plan at once, as Changes records it; false when nothing changed. */
    apply: (plan: Plan) => Promise<boolean>;
    /** The topic's folder, which a card goes into. */
    topic: string;
    /** The topic's title, as the lecturer reads it. */
    name: string;
  }
  let { cards, apply, topic, name }: Props = $props();

  let open = $state(false);
  let harvest = $state<TutorsCards | null>(null);
  let problem = $state<string | null>(null);
  let reading = $state(false);
  let typed = $state("");
  let adding = $state<string | null>(null);
  let said = $state<{ ok: boolean; line: string } | null>(null);
  /** The card size the lecturer searches at (STU-0510); "" for any size. */
  let size = $state<CardSize | "">("");
  const index = $derived(harvest === null ? [] : cardIndex(harvest));
  const counts = $derived(cardCountsLine(cardCounts(index)));
  const matches = $derived(findCards(index, typed, undefined, size === "" ? null : size));
  const keyOf = (entry: CardEntry) => entry.card.link;

  async function read() {
    reading = true;
    problem = null;
    try {
      const got = await cards.read();
      if (got.ok) harvest = got.cards;
      else problem = got.problem;
    } finally {
      reading = false;
    }
  }
  async function show() {
    open = !open;
    if (open && harvest === null && !reading) await read();
  }
  /** A card's content copied into this topic and saved at once (STU-0516); Changes can take it out again. */
  async function add(entry: CardEntry) {
    adding = keyOf(entry);
    try {
      const planned = await cards.plan(topic, entry);
      if (!planned.ok) return void (said = { ok: false, line: planned.problem });
      const without =
        planned.missing.length === 0 ? "" : ` Studio couldn't download ${planned.missing.join(", ")}, so the copy is without ${planned.missing.length === 1 ? "it" : "them"}.`;
      said = (await apply(planned.plan))
        ? { ok: true, line: `Copied ${entry.card.title} into ${name}.${without} It is yours to change now. To take it out again, open Changes.` }
        : { ok: false, line: `Nothing was added: ${name} changed while you were choosing. Try again.` };
    } finally {
      adding = null;
    }
  }
  /** The first letters of a card's title, for a card with no picture. */
  const initials = (title: string) =>
    title
      .split(/\s+/)
      .filter((word) => /^\p{L}/u.test(word))
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("") || "T";
</script>

<section class="tutors-cards" aria-labelledby="tutors-cards-title">
  <h3 id="tutors-cards-title">
    <button class="toggle" aria-expanded={open} onclick={show}>Add a card from Tutors</button>
  </h3>
  {#if open}
    <p class="hint">
      Courses, topics, talks, labs and lab steps other lecturers publish on Tutors, as cards. Adding one copies its writing, pictures, PDFs and archives into {name}, so the course
      has its own copy, and Borrowed material says where it came from.
    </p>
    {#if reading}
      <p class="status" role="status">Reading the Tutors cards…</p>
    {:else if problem !== null}
      <p class="problem" role="alert">{problem}</p>
      <button class="quiet" onclick={read}>Try again</button>
    {:else if harvest !== null}
      <label>
        Search Tutors cards by name
        <input type="search" bind:value={typed} placeholder="git, javascript, databases" autocomplete="off" />
      </label>
      <label>
        Card size
        <select bind:value={size}>
          <option value="">Any size</option>
          {#each CARD_SIZES as choice (choice.size)}<option value={choice.size}>{choice.label}</option>{/each}
        </select>
      </label>
      <p class="status" role="status" aria-live="polite">
        {typed.trim() === "" ? `${counts} on Tutors.` : cardsCount(matches.length, typed)}
      </p>
      {#if said}<p class={said.ok ? "status" : "problem"} role={said.ok ? "status" : "alert"}>{said.line}</p>{/if}
      {#if matches.length > 0}
        <ul class="found" aria-label="Tutors cards found">
          {#each matches as entry (keyOf(entry))}
            <li>
              {#if entry.card.img}
                <img class="picture" src={entry.card.img} alt="" loading="lazy" referrerpolicy="no-referrer" />
              {:else}
                <span class="picture letters" aria-hidden="true">{initials(entry.card.title)}</span>
              {/if}
              <span class="words">
                <span class="title">{entry.card.title}</span>
                {#if entry.card.summary}<span class="summary">{entry.card.summary}</span>{/if}
                <span class="where">{cardWhere(entry)}</span>
              </span>
              <button class="quiet" aria-label={`Add ${entry.card.title} to this topic`} disabled={adding !== null} onclick={() => add(entry)}>Add to this topic</button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  {/if}
</section>

<style>
  .tutors-cards {
    margin-top: var(--space-6);
    padding: var(--space-5);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: var(--ui-surface);
    display: grid;
    gap: var(--space-3);
  }
  h3 {
    margin: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  .toggle {
    all: unset;
    cursor: pointer;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
  .toggle::after {
    content: "▸";
    margin-left: var(--space-2);
    color: var(--ui-muted);
  }
  .toggle[aria-expanded="true"]::after {
    content: "▾";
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
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-ink);
  }
  input,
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
  .found {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }
  .found li {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: var(--space-3);
    align-items: center;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
  }
  .picture {
    width: 3.5rem;
    height: 3.5rem;
    border-radius: var(--radius-control);
    object-fit: cover;
  }
  .letters {
    display: grid;
    place-items: center;
    background: var(--ui-resource-web);
    color: var(--ui-ink);
    font-weight: var(--weight-semibold);
  }
  .words {
    display: grid;
    gap: var(--space-1);
    min-width: 0;
  }
  .title {
    font-weight: var(--weight-medium);
  }
  .summary {
    font-size: var(--font-label);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .where {
    font-size: var(--font-caption);
    color: var(--ui-muted);
  }
  .quiet {
    font: inherit;
    font-size: var(--font-label);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ui-ink);
    cursor: pointer;
    justify-self: start;
  }
  .quiet:hover {
    background: var(--ui-raised);
  }
</style>
