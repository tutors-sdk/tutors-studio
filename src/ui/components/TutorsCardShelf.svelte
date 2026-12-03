<script lang="ts">
  import {
    CARD_SIZES,
    cardCounts,
    cardCountsLine,
    cardIndex,
    cardsCount,
    cardTopics,
    cardWhere,
    findCards,
    type CardEntry,
    type CardSize,
    type CardsRead,
    type TutorsCards,
  } from "../../domain/tutors-cards.ts";
  import type { LibraryInto } from "../app-props.ts";

  interface Props {
    /** The Tutors cards, read the first time they are wanted. */
    read: () => Promise<CardsRead>;
    /** The course open now, whose topics a card can go into; absent with no course open. */
    into?: LibraryInto;
  }
  let { read, into }: Props = $props();

  /** How many cards the shelf shows before anything is typed: the busiest courses' cards of the size chosen. */
  const SHOWN_FIRST = 12;

  let harvest = $state<TutorsCards | null>(null);
  let problem = $state<string | null>(null);
  let reading = $state(false);
  let typed = $state("");
  let adding = $state<string | null>(null);
  let said = $state<{ ok: boolean; line: string } | null>(null);
  /** The card size the lecturer browses at (STU-0510); "" for any size, which starts with whole courses. */
  let size = $state<CardSize | "">("");
  const index = $derived(harvest === null ? [] : cardIndex(harvest));
  const counts = $derived(cardCountsLine(cardCounts(index)));
  const matches = $derived(
    typed.trim() === ""
      ? index.filter((entry) => entry.kind === (size === "" ? "course" : size)).slice(0, SHOWN_FIRST)
      : findCards(index, typed, undefined, size === "" ? null : size),
  );
  const topics = $derived(into ? cardTopics(into.map) : []);
  /** The topic each card goes into, by the card's link: the first topic until the lecturer chooses another. */
  let chosen = $state<Record<string, string>>({});
  const keyOf = (entry: CardEntry) => entry.card.link;

  async function load() {
    reading = true;
    problem = null;
    try {
      const got = await read();
      if (got.ok) harvest = got.cards;
      else problem = got.problem;
    } finally {
      reading = false;
    }
  }
  $effect(() => void load());

  /** A card put into the chosen topic of the open course as a link and saved at once (STU-0507). */
  async function add(entry: CardEntry) {
    if (!into?.cards) return;
    const topic = chosen[keyOf(entry)] ?? topics[0]?.path;
    if (topic === undefined) return;
    const title = topics.find((t) => t.path === topic)?.title ?? topic;
    adding = keyOf(entry);
    try {
      const planned = await into.cards(topic, entry);
      if (!planned.ok) return void (said = { ok: false, line: planned.problem });
      said = (await into.accept(planned.plan))
        ? { ok: true, line: `Added a link to ${entry.card.title} in ${title} of ${into.name}. To take it out again, open Changes.` }
        : { ok: false, line: `Nothing was added: ${into.name} changed while you were choosing. Try again.` };
    } finally {
      adding = null;
    }
  }
  const initials = (title: string) =>
    title
      .split(/\s+/)
      .filter((word) => /^\p{L}/u.test(word))
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("") || "T";
</script>

<section class="shelf" aria-labelledby="tutors-cards-shelf-title">
  <h2 id="tutors-cards-shelf-title">Tutors cards</h2>
  <p class="hint">
    Courses, topics, talks, labs and lab steps lecturers publish on Tutors, gathered from the Tutors catalogue. Choose the size you want: a whole course, a topic, one talk or lab,
    or a single lab step. A card goes into a topic of your course as a link that students open on Tutors.
  </p>
  {#if reading}
    <p class="status" role="status">Reading the Tutors cards…</p>
  {:else if problem !== null}
    <p class="problem" role="alert">{problem}</p>
    <button class="quiet" onclick={load}>Try again</button>
  {:else if harvest !== null}
    <div class="filters">
      <label class="search">
        Search Tutors cards by name
        <input type="search" bind:value={typed} placeholder="git, javascript, databases" autocomplete="off" />
      </label>
      <label class="search">
        Card size
        <select bind:value={size}>
          <option value="">Any size</option>
          {#each CARD_SIZES as choice (choice.size)}<option value={choice.size}>{choice.label}</option>{/each}
        </select>
      </label>
    </div>
    <p class="status" role="status" aria-live="polite">
      {typed.trim() === "" ? `${counts}. The most visited courses first; search by name, or choose a card size.` : cardsCount(matches.length, typed)}
    </p>
    {#if !into}<p class="hint">Open a course to add cards to its topics.</p>{:else if topics.length === 0}<p class="hint">{into.name} has no topics yet to add a card to.</p>{/if}
    {#if said}<p class={said.ok ? "status" : "problem"} role={said.ok ? "status" : "alert"}>{said.line}</p>{/if}
    <ul class="cards" aria-label="Tutors cards">
      {#each matches as entry (keyOf(entry))}
        <li class="card">
          {#if entry.card.img}
            <img class="picture" src={entry.card.img} alt="" loading="lazy" referrerpolicy="no-referrer" />
          {:else}
            <span class="picture letters" aria-hidden="true">{initials(entry.card.title)}</span>
          {/if}
          <span class="title">{entry.card.title}</span>
          {#if entry.card.summary}<span class="summary">{entry.card.summary}</span>{/if}
          <span class="where">{cardWhere(entry)}</span>
          {#if into?.cards && topics.length > 0}
            <span class="add">
              <select
                aria-label={`Topic for ${entry.card.title}`}
                value={chosen[keyOf(entry)] ?? topics[0].path}
                onchange={(event) => (chosen = { ...chosen, [keyOf(entry)]: (event.currentTarget as HTMLSelectElement).value })}
              >
                {#each topics as topic (topic.path)}<option value={topic.path}>{topic.title}</option>{/each}
              </select>
              <button class="quiet" aria-label={`Add ${entry.card.title} to the chosen topic`} disabled={adding !== null} onclick={() => add(entry)}>Add</button>
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .shelf {
    display: grid;
    gap: var(--space-3);
  }
  h2 {
    margin: 0;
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
  .filters {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    gap: var(--space-3);
  }
  @media (max-width: 40rem) {
    .filters {
      grid-template-columns: 1fr;
    }
  }
  .search {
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
    min-width: 0;
  }
  .cards {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--space-3);
  }
  .card {
    display: grid;
    align-content: start;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    background: var(--ui-surface);
  }
  .picture {
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius-control);
    object-fit: cover;
  }
  .letters {
    display: grid;
    place-items: center;
    background: var(--ui-resource-web);
    color: var(--ui-ink);
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  .title {
    font-weight: var(--weight-semibold);
  }
  .summary {
    font-size: var(--font-label);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .where {
    font-size: var(--font-caption);
    color: var(--ui-muted);
  }
  .add {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-2);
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
  }
  .quiet:hover {
    background: var(--ui-raised);
  }
</style>
