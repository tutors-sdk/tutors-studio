<script lang="ts">
  import { findInLibrary, foundCount, foundLine, foundWhere, libraryIndex, type LibraryEntry } from "../../domain/library-search.ts";
  import type { Library } from "../../domain/library.ts";
  import type { WeekLibrary } from "./node-detail-props.ts";

  interface Props {
    library: WeekLibrary;
    /** The week's folder, which what is found is copied into. */
    week: string;
    /** The week's title, as the lecturer reads it. */
    name: string;
  }
  let { library, week, name }: Props = $props();
  /** What the last Add did, or why it couldn't (STU-0460). */
  let said = $state<{ ok: boolean; line: string } | null>(null);
  let adding = $state<string | null>(null);

  let open = $state(false);
  /** What Studio found when it last looked; null until read, or when it never has looked. */
  let found = $state<Library | null>(null);
  let folders = $state<string[] | null>(null);
  let looking = $state<string | null>(null);
  let typed = $state("");
  const index = $derived(found === null ? [] : libraryIndex(found));
  const matches = $derived(findInLibrary(index, typed));
  const courses = $derived(new Set(index.map((entry) => `${entry.course.library}/${entry.course.path}`)).size);

  async function show() {
    open = !open;
    if (!open || folders !== null) return;
    [folders, found] = await Promise.all([library.folders(), library.remembered()]);
  }
  /** Studio has never looked through the library: it looks now, saying how far it has got (STU-0448). */
  async function look() {
    looking = "Looking for courses…";
    try {
      found = await library.look((line) => (looking = `${line}…`));
    } finally {
      looking = null;
    }
  }
  /** A found week or item, copied into this week and saved at once; Changes can put it back (STU-0460). */
  async function add(entry: LibraryEntry) {
    const { library: from, path, title, entry: shared } = entry.course;
    adding = `${from}/${path}:${entry.item.path}`;
    try {
      const planned = await library.plan([{ course: { library: from, path, title, entry: shared }, item: entry.item, into: week }]);
      if (!planned.ok) return void (said = { ok: false, line: planned.problems.join(" ") });
      said = (await library.apply(planned.plan))
        ? { ok: true, line: `Copied ${entry.item.title} from ${title} into ${name}. To take it out again, open Changes.` }
        : { ok: false, line: `Nothing was copied: ${name} changed while you were choosing. Try again.` };
    } finally {
      adding = null;
    }
  }
</script>

<section class="week-library" aria-labelledby="week-library-title">
  <h3 id="week-library-title">
    <button class="toggle" aria-expanded={open} onclick={show}>Add from your library</button>
  </h3>
  {#if open}
    <p class="hint">
      Search the courses in your library by name, and add a lecture, a lab or a whole topic's material to {name}. Studio copies it in; the original stays as it is.
    </p>
    {#if folders === null}
      <p class="status" role="status">Reading your library…</p>
    {:else if folders.length === 0}
      <p class="status">Your library has no folders yet. Press Your library at the top to add the folders where you keep Tutors courses.</p>
    {:else if found === null}
      <p class="status" role="status" aria-live="polite">{looking ?? "Studio hasn't looked through your library folders yet."}</p>
      {#if looking === null}<button class="quiet" onclick={look}>Look through my library</button>{/if}
    {:else}
      <label>
        Search your library by name
        <input type="search" bind:value={typed} placeholder="git, css grid, week 3 lab" autocomplete="off" />
      </label>
      <p class="status" role="status" aria-live="polite">
        {typed.trim() === "" ? `${index.length} topics and items in ${courses} course${courses === 1 ? "" : "s"}.` : foundCount(matches.length, typed)}
      </p>
      {#if said}<p class={said.ok ? "status" : "problem"} role={said.ok ? "status" : "alert"}>{said.line}</p>{/if}
      {#if matches.length > 0}
        <ul class="found" aria-label="Found in your library">
          {#each matches as entry (`${entry.course.library}/${entry.course.path}:${entry.item.path}`)}
            <li>
              <span class="name">{foundLine(entry)}<span class="where">{foundWhere(entry)}</span></span>
              <button class="quiet" aria-label={`Add ${entry.item.title} from ${entry.course.title} to this topic`} disabled={adding !== null} onclick={() => add(entry)}
                >Add to this topic</button
              >
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  {/if}
</section>

<style>
  .week-library {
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
    margin: 0;
    font-size: var(--font-label);
    color: var(--ui-danger);
  }
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-ink);
  }
  input {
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
    display: flex;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
  }
  .name {
    display: grid;
    gap: var(--space-1);
    font-weight: var(--weight-medium);
  }
  .where {
    font-size: var(--font-caption);
    font-weight: var(--weight-regular);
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
    flex: none;
    justify-self: start;
  }
  .quiet:hover {
    background: var(--ui-raised);
  }
</style>
