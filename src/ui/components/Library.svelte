<script lang="ts">
  import {
    lastPart,
    lendable,
    linkedCourse,
    libraryOrder,
    libraryProgressLine,
    type Library,
    type LibraryCourse,
    type LibraryItem,
    type LibraryProgress,
  } from "../../domain/library.ts";
  import { pickable, type ComposePick } from "../../domain/compose.ts";
  import { labelFor } from "../../domain/course-map.ts";
  import type { LibraryInto, LibraryScreen, OpenedCourse } from "../app-props.ts";
  import type { LibraryWatch } from "../../application/use-cases/library.ts";
  import Compose from "./Compose.svelte";
  import { folderLabel } from "../../domain/drive.ts";
  import DriveFolder from "./DriveFolder.svelte";
  import Share from "./Share.svelte";
  import LibraryInTutors from "./LibraryInTutors.svelte";
  import Borrow from "./Borrow.svelte";
  import TutorsCardShelf from "./TutorsCardShelf.svelte";
  import TutorsCardPicks from "./TutorsCardPicks.svelte";
  import type { CardPick } from "../../domain/tutors-cards.ts";
  import { borrowable, borrowPlaces, firstPlace, repicked, type BorrowPick } from "../../domain/borrow.ts";
  import { untrack } from "svelte";
  import { addPicksTo } from "../week-library.ts";

  interface Props {
    library: LibraryScreen;
    /** Asks the lecturer for a folder on this computer; null when they cancelled. Absent in the browser preview. */
    choose?: (title: string) => Promise<string | null>;
    /** Opens a course in Studio: one in the library by its folder, to fix it or work on it, or one just composed. */
    onOpen: (course: string | OpenedCourse) => void;
    onClose: () => void;
    /** The course open now, which picks are copied into (ADR 0070); absent from the start screen, where picks make a new course. */
    into?: LibraryInto;
    /** The lecturer's courses, any of which picks can be added to (STU-0449): choosing one opens it, null closes the open one for a new course. */
    courses?: { list: { path: string; name: string }[]; open: { path: string; name: string } | null; choose: (path: string | null) => void | Promise<void> };
  }
  let { library: screen, choose, onOpen, onClose, into, courses }: Props = $props();
  /** Every course picks can go to: the lecturer's courses, with the open one even when it isn't among them (STU-0468). */
  const pickTo = $derived(addPicksTo(courses, into !== undefined));
  let switching = $state(false);
  async function target(event: Event) {
    const path = (event.currentTarget as HTMLSelectElement).value;
    switching = true;
    try {
      await courses?.choose(path === "" ? null : path);
    } finally {
      switching = false;
    }
  }
  const shelf = $derived(screen.shelf);
  /** The Tutors cards picked for the open course, shown on the left with the topic each is going to (STU-0513). */
  let cardPicks = $state<CardPick[]>([]);
  const showsPicks = $derived(into?.cards !== undefined && screen.tutorsCards !== undefined);

  let folders = $state<string[]>([]);
  let library = $state<Library | null>(null);
  /** The ready course whose weeks and items are shown, by its folder. */
  let shown = $state<string | null>(null);
  let picks = $state<ComposePick[]>([]);
  /** Picks for the open course, each with where it goes in it. */
  let borrowed = $state<BorrowPick[]>([]);
  // Choosing another course keeps what was picked, each placed in the course now chosen (STU-0449).
  $effect(() => {
    const map = into?.map ?? null;
    untrack(() => {
      if (picks.length === 0 && borrowed.length === 0) return;
      ({ picks, borrowed } = repicked({ picks, borrowed }, map));
    });
  });
  /** When Studio last looked through the library folders (ISO time), shown while it shows what it found then (STU-0328). */
  let looked = $state<string | null>(null);
  /** The ready course being shared from, by its folder. */
  let sharing = $state<string | null>(null);
  let searching = $state(false);
  /** How far the search has got, and the courses checked so far, shown as it goes (STU-0301, STU-0302). */
  let progress = $state<LibraryProgress | null>(null);
  let stopping = false;
  /** Each search's number, so a search that is replaced or stopped stops reporting. */
  let run = 0;

  /** Looks through every library folder, or only `only`, keeping what was found in the others (STU-0329, STU-0331). */
  async function search(only?: string) {
    const mine = ++run;
    stopping = false;
    searching = true;
    progress = null;
    const sofar: LibraryCourse[] = [];
    const before = library ?? { courses: [], unread: [] };
    library = only === undefined ? { courses: [], unread: [] } : before;
    try {
      const watch: LibraryWatch = {
        progress: (next) => mine === run && (progress = next),
        course: (course) => {
          if (mine !== run) return;
          sofar.push(course);
          library = { courses: libraryOrder([...(only === undefined ? [] : before.courses.filter((other) => other.library !== only)), ...sofar]), unread: [] };
        },
        stopped: () => stopping || mine !== run,
      };
      const found = only === undefined ? await shelf.search(watch) : await shelf.searchOne(only, watch);
      if (mine === run) {
        library = found;
        if (!found.stopped) looked = new Date().toISOString();
      }
    } finally {
      if (mine === run) {
        searching = false;
        progress = null;
      }
    }
  }
  /** Stop looking (STU-0305): the courses found so far stay. */
  const stop = () => (stopping = true);
  /** What Studio found last time shows at once; it looks only when it never has (STU-0328). */
  async function load() {
    folders = await shelf.folders();
    const remembered = await shelf.remembered();
    if (remembered === null) return search();
    library = remembered.library;
    looked = remembered.looked;
  }
  async function add() {
    const chosen = (await choose?.("Choose a folder where you keep Tutors courses")) ?? null;
    if (chosen === null) return;
    folders = await shelf.add(chosen);
    await search(chosen);
  }
  /** A Drive folder, by the link the lecturer pasted (ADR 0064). */
  async function addDrive(folder: string) {
    folders = await shelf.add(folder);
    await search(folder);
  }
  /** Taking a folder out drops what was found there, without looking again (STU-0330). */
  async function remove(folder: string) {
    folders = await shelf.remove(folder);
    library = (await shelf.remembered())?.library ?? library;
  }
  $effect(() => {
    void load();
    // Leaving the screen stops the search.
    return () => void (run += 1);
  });

  const ready = $derived(library?.courses.filter((course) => course.group === "ready") ?? []);
  const fixing = $derived(library?.courses.filter((course) => course.group === "needs-fixing") ?? []);
  /** Whether any course has something to pick: a ready course, or one that needs fixing with parts that don't (STU-0450). */
  const lends = $derived(library?.courses.some((course) => course.items.some(lendable)) ?? false);
  const where = (course: LibraryCourse) =>
    course.entry
      ? `${course.entry.publisher}/${course.entry.name} in ${lastPart(course.entry.registry === "" ? course.library : course.entry.registry)}`
      : course.path === ""
        ? lastPart(course.library)
        : `${lastPart(course.library)}/${course.path}`;
  const folderOf = (course: LibraryCourse) => (course.path === "" ? course.library : `${course.library}/${course.path}`);
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const picked = (course: LibraryCourse, item: LibraryItem) =>
    [...picks, ...borrowed].some((pick) => pick.course.library === course.library && pick.course.path === course.path && pick.item.path === item.path);
  /** A whole week goes in the next week of the new course; an item goes in week 1 until the lecturer moves it. */
  function pick(course: LibraryCourse, item: LibraryItem) {
    const from = { library: course.library, path: course.path, title: course.title, entry: course.entry };
    // With a course open, a pick goes into it: a week or unit at its end, an item in its first week (ADR 0070).
    if (into) return void (borrowed = [...borrowed, { course: from, item, into: firstPlace(borrowPlaces(into.map, item.kind)) }]);
    const weeks = picks.filter((other) => other.item.kind === "topic").map((other) => other.week);
    const week = item.kind === "topic" ? Math.max(0, ...weeks) + 1 : 1;
    picks = [...picks, { course: { library: course.library, path: course.path, title: course.title }, item, week }];
  }
  /** The library course a link opens, shown with its weeks, lectures and labs to pick from (STU-0454). */
  function showLinked(course: LibraryCourse) {
    shown = folderOf(course);
    requestAnimationFrame(() => document.getElementById(`course-${folderOf(course)}`)?.scrollIntoView({ block: "start" }));
  }
  /** After a share: the registry joins the library, so what was shared can be picked from. */
  async function shared(registry: string) {
    folders = await shelf.add(registry);
    await search(registry);
  }
  async function create(...args: Parameters<LibraryScreen["create"]>) {
    const made = await screen.create(...args);
    if (made !== null && !("reason" in made)) onOpen(made);
    return made;
  }
</script>

{#snippet itemList(course: LibraryCourse)}
  <ul class="items" aria-label={`Topics and items in ${course.title}`}>
    {#each course.items.filter(into ? borrowable : pickable) as item (item.path)}
      <li class:week={item.kind === "topic"}>
        <span>{labelFor(item.kind)}: {item.title}</span>
        {#if item.problems}
          <!-- What has a problem in it waits until it is fixed; the rest of its course can still be picked (STU-0451). -->
          <span class="facts">{count(item.problems, "problem")} to fix</span>
        {:else if item.linksTo !== undefined}
          <!-- A card that opens another course: its labs and talks are picked from that course (STU-0454). -->
          {@const linked = linkedCourse(library?.courses ?? [], item.linksTo)}
          {#if linked}
            <button class="quiet" aria-label={`Pick from ${linked.title}, which ${item.title} links to`} onclick={() => showLinked(linked)}>Pick from {linked.title}</button>
          {:else}
            <span class="facts">Links to the course {item.linksTo}, which isn't in your library</span>
          {/if}
        {:else if item.links}
          <span class="facts">Links to other courses: pick inside it</span>
        {:else if picked(course, item)}
          <span class="facts">Picked</span>
        {:else}
          <button class="quiet" aria-label={`Pick ${item.title} from ${course.title}`} onclick={() => pick(course, item)}>Pick</button>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

<main class="start library" class:with-picks={showsPicks}>
  {#if showsPicks && into}<TutorsCardPicks {into} bind:picks={cardPicks} />{/if}
  <div class="panel">
    <h1>Your library</h1>
    <p>
      Add the folders where you keep Tutors courses. Studio looks through each folder and every folder inside it, lists each course it finds and checks it. A course that is ready
      lends its weeks, lectures and labs to a new course; one that needs fixing says how many problems to fix, and still lends the parts that have none. Studio never changes a
      course here.
    </p>

    {#if folders.length > 0}
      <ul class="folders" aria-label="Library folders">
        {#each folders as folder (folder)}
          <li>
            <span class="path">{folderLabel(folder)}</span>
            <button class="quiet" aria-label={`Take ${lastPart(folder)} out of your library`} onclick={() => remove(folder)}>Take out</button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if choose}<button class={folders.length === 0 ? "primary" : "secondary"} onclick={add}>Add a folder</button>{/if}
    {#if screen.drive}<DriveFolder drive={screen.drive} label="Add a Google Drive folder" onFolder={addDrive} />{/if}

    {#if searching}
      <div class="searching">
        <p class="status" role="status" aria-live="polite">
          {progress === null ? "Looking for courses…" : `${libraryProgressLine(progress)}…`}
          {#if library && library.courses.length > 0}<br />{count(library.courses.length, "course")} listed so far.{/if}
        </p>
        <button class="quiet" onclick={stop}>Stop looking</button>
      </div>
    {:else if library?.stopped}
      <p class="status" role="status">You stopped the search. These are the courses Studio found before it stopped.</p>
    {:else if looked && folders.length > 0}
      <p class="status looked">
        Studio last looked through these folders {new Date(looked).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}.
        <button class="quiet" onclick={() => search()}>Look again</button>
      </p>
    {/if}
    {#if borrowed.length + picks.length > 0}<p class="status">
        <a href={into ? "#borrow-title" : "#compose-title"}>{count(borrowed.length + picks.length, "pick")}: see where each goes</a>
      </p>{/if}
    {#if library}
      {#each library.unread as unread (unread.library)}
        <p class="status" role="status">Studio couldn't search {unread.library}: {unread.message}</p>
      {/each}
      {#if !searching && library.courses.length > 0}
        <p class="status" role="status">Found {count(library.courses.length, "course")}: {ready.length} ready to use, {fixing.length} to fix.</p>
      {/if}
      {#if !searching && folders.length > 0 && library.courses.length === 0}
        <p class="status" role="status">There are no Tutors courses in these folders yet. A course is a folder with a course.md in it.</p>
      {/if}
      {#if screen.tutors && !searching && ready.length > 0}
        <LibraryInTutors show={screen.tutors} courses={library.courses} />
      {/if}
      {#if ready.length > 0}
        <h2 id="ready-title">Ready to use ({ready.length})</h2>
        <ul class="courses" aria-labelledby="ready-title">
          {#each ready as course (folderOf(course))}
            <li id={`course-${folderOf(course)}`}>
              <span class="name">{course.title}</span>
              <span class="path">{where(course)}</span>
              <span class="facts"
                >{count(course.items.length, "item")}{course.entry
                  ? `, version ${course.entry.version}, ${course.entry.licence}`
                  : course.warnings > 0
                    ? `, ${count(course.warnings, "warning")}`
                    : ""}</span
              >
              <span class="buttons">
                <button
                  class="quiet"
                  aria-expanded={shown === folderOf(course)}
                  aria-label={`Pick from ${course.title}`}
                  onclick={() => (shown = shown === folderOf(course) ? null : folderOf(course))}>Pick from it</button
                >
                {#if !course.entry}
                  <button
                    class="quiet"
                    aria-expanded={sharing === folderOf(course)}
                    aria-label={`Share from ${course.title}`}
                    onclick={() => (sharing = sharing === folderOf(course) ? null : folderOf(course))}>Share</button
                  >
                  <button class="quiet" aria-label={`Open ${course.title}`} onclick={() => onOpen(folderOf(course))}>Open</button>
                {/if}
              </span>
              {#if sharing === folderOf(course)}
                <Share {course} share={screen.share} drive={screen.drive} onShared={shared} onClose={() => (sharing = null)} />
              {/if}
              {#if shown === folderOf(course)}{@render itemList(course)}{/if}
            </li>
          {/each}
        </ul>
      {/if}
      {#if fixing.length > 0}
        <h2 id="fixing-title">Needs fixing ({fixing.length})</h2>
        <p class="hint">Each has problems to fix, but you can still pick its topics, lectures and labs that have none. Open one, and Check shows what to fix.</p>
        <ul class="courses" aria-labelledby="fixing-title">
          {#each fixing as course (folderOf(course))}
            <li id={`course-${folderOf(course)}`}>
              <span class="name">{course.title}</span>
              <span class="path">{where(course)}</span>
              <span class="facts">{count(course.errors, "problem")} to fix; {course.items.filter(lendable).length} of {count(course.items.length, "item")} can be used now</span>
              <span class="buttons">
                {#if course.items.some(lendable)}<button
                    class="quiet"
                    aria-expanded={shown === folderOf(course)}
                    aria-label={`Pick from ${course.title}`}
                    onclick={() => (shown = shown === folderOf(course) ? null : folderOf(course))}>Pick from it</button
                  >{/if}
                <button class="quiet" aria-label={`Open ${course.title} to fix it`} onclick={() => onOpen(folderOf(course))}>Open</button>
              </span>
              {#if shown === folderOf(course)}{@render itemList(course)}{/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#if screen.tutorsCards}<TutorsCardShelf read={screen.tutorsCards} {into} bind:picks={cardPicks} />{/if}
    {#if pickTo.options.length > 1 && lends}
      <label class="target">
        Add picks to
        <select value={pickTo.chosen} disabled={switching} onchange={target}>
          {#each pickTo.options as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
        </select>
      </label>
    {/if}
    {#if into && borrowed.length > 0}
      <Borrow bind:picks={borrowed} {into} onRemove={(index) => (borrowed = borrowed.filter((_, at) => at !== index))} onDone={onClose} />
    {:else if into && lends}
      <p class="hint">To add to {into.name}, press Pick from it on a course and pick its units, topics, lectures and labs.</p>
    {:else if picks.length > 0}
      <Compose bind:picks preview={screen.preview} onCreate={create} onRemove={(index) => (picks = picks.filter((_, at) => at !== index))} />
    {:else if lends}
      <p class="hint">
        To make a new course from these, press Pick from it on a course and pick its weeks, lectures and labs. {pickTo.options.length > 1
          ? "To add them to a course you have, choose it in Add picks to."
          : "To add them to a course you have, open that course, then press Your library."}
      </p>
    {/if}
    <button class="link" onclick={onClose}>Back</button>
  </div>
</main>

<style>
  .library {
    display: grid;
    place-items: center;
    padding: var(--space-8);
    overflow-y: auto;
  }
  .with-picks {
    grid-template-columns: minmax(260px, 340px) minmax(0, 640px);
    place-items: start;
    justify-content: center;
    gap: var(--space-6);
  }
  @media (max-width: 860px) {
    .with-picks {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .panel {
    width: min(640px, 100%);
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-panel);
    padding: var(--space-10);
  }
  h1 {
    margin: 0 0 var(--space-3);
    font-size: var(--font-heading);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-heading);
  }
  h2 {
    margin: var(--space-6) 0 var(--space-2);
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  p {
    margin: 0 0 var(--space-4);
    color: var(--ui-muted);
  }
  .target {
    display: grid;
    gap: var(--space-1);
    margin-top: var(--space-6);
    font-size: var(--font-label);
    color: var(--ui-ink);
  }
  .target select {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .status {
    margin-top: var(--space-4);
    color: var(--ui-ink);
  }
  .hint {
    font-size: var(--font-label);
  }
  .searching {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .searching .status {
    margin-bottom: var(--space-4);
  }
  ul {
    list-style: none;
    margin: 0 0 var(--space-4);
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }
  .folders li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .courses > li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-1) var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
  }
  .buttons {
    grid-row: 1 / span 3;
    grid-column: 2;
    align-self: center;
    display: flex;
    gap: var(--space-2);
  }
  .items {
    grid-column: 1 / -1;
    max-height: 320px;
    overflow-y: auto;
    margin: var(--space-2) 0 0;
    padding: var(--space-2) 0 0;
    border-top: 1px solid var(--ui-border);
  }
  .items li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-left: var(--space-4);
  }
  .items li.week {
    padding-left: 0;
    font-weight: var(--weight-medium);
  }
  .name {
    font-weight: var(--weight-medium);
  }
  .path,
  .facts {
    font-size: var(--font-caption);
    color: var(--ui-muted);
    overflow-wrap: anywhere;
  }
  button {
    min-height: 44px;
    font: inherit;
    cursor: pointer;
  }
  .primary,
  .secondary {
    font-size: var(--font-control);
    font-weight: var(--weight-medium);
    padding: var(--space-3) var(--space-5);
    border-radius: var(--radius-control);
  }
  .primary {
    border: none;
    background: var(--ui-brand);
    color: var(--ui-on-brand);
  }
  .primary:hover {
    background: var(--ui-brand-hover);
  }
  .secondary {
    border: 1px solid var(--ui-control-border);
    background: var(--ui-surface);
    color: var(--ui-ink);
  }
  .secondary:hover,
  .quiet:hover {
    background: var(--ui-raised);
  }
  .quiet {
    padding: var(--space-2) var(--space-3);
    font-size: var(--font-label);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ui-ink);
  }
  .link {
    display: block;
    margin-top: var(--space-6);
    padding: var(--space-2) 0;
    font-size: var(--font-label);
    border: none;
    background: none;
    color: var(--ui-muted);
    text-decoration: underline;
  }
</style>
