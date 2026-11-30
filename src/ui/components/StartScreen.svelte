<script lang="ts">
  import type { RecentCourse } from "../../application/use-cases/recent-courses.ts";
  import { offersSample } from "../../domain/new-course.ts";
  import { HOME_WORDS, homeLine } from "../../domain/welcome.ts";

  interface Props {
    onOpen: () => void;
    onNew: () => void;
    onSettings?: () => void;
    /** The courses opened lately, newest first (feature 9). */
    recent?: RecentCourse[];
    onRecent?: (path: string) => void;
    /** Takes a course off the list; its folder and files stay where they are (STU-0148). */
    onForget?: (path: string) => void;
    /** Why a recent course didn't open, or which course was just forgotten. */
    notice?: string;
    /** Puts the course just forgotten back where it was (STU-0149). */
    onPutBack?: () => void;
    /** Makes the sample course to try Studio on, offered on a first run (STU-0210, STU-0211). */
    onSample?: () => void;
    /** Opens the Studio guide, a Tutors course about Studio (STU-0356). */
    onGuide?: () => void;
    /** Change a copy of the guide in Studio, made in a folder the lecturer picks (STU-0357). */
    onGuideCopy?: () => void;
    /** The library: folders where the lecturer keeps courses, searched and checked (STU-0261). */
    onLibrary?: () => void;
    /** View Tutors locally: Tutors' own home page in its window (STU-0311), the step under way, and why it didn't open. Absent in the browser preview. */
    tutors?: { onView: () => void; opening: string | null; failed: string | null };
    /** Studio's home folder and Set home or Change home (STU-0421, STU-0422); absent in the browser preview. */
    home?: { folder: string | null; onChoose: () => void };
  }
  let { onOpen, onNew, onSettings, recent = [], onRecent, onForget, notice = "", onPutBack, onSample, onGuide, onGuideCopy, onLibrary, tutors, home }: Props = $props();
</script>

<main class="start">
  <div class="panel">
    <h1>Tutors Studio</h1>
    <p>See your course the way Tutors will publish it, and fix what's missing before your students notice.</p>
    {#if home}
      <div class="home">
        <p class="home-line" title={HOME_WORDS.about}>{homeLine(home.folder)}</p>
        <button class="secondary small" onclick={home.onChoose}>{home.folder === null ? HOME_WORDS.set : HOME_WORDS.change}</button>
      </div>
    {/if}
    {#if notice}
      <p class="notice" role="status">
        {notice}
        {#if onPutBack}<button class="link inline" onclick={onPutBack}>Put it back</button>{/if}
      </p>
    {/if}
    {#if recent.length > 0 && onRecent}
      <h2 id="recent-title">Your courses</h2>
      <ul class="recent" aria-labelledby="recent-title">
        {#each recent as course (course.path)}
          <li>
            <button class="course" onclick={() => onRecent(course.path)}>
              <span class="name">{course.name}</span>
              <span class="path">{course.path}</span>
            </button>
            {#if onForget}
              <button class="forget" aria-label={`Forget ${course.name}`} title="Take it off this list. Its files stay where they are." onclick={() => onForget(course.path)}>
                Forget
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      {#if onForget}<p class="forget-hint">Forget takes a course off this list. Its folder and files stay where they are.</p>{/if}
    {/if}
    <div class="actions">
      <button class="primary" onclick={onNew}>Start a new course</button>
      <button class="secondary" onclick={onOpen}>Load a course</button>
      {#if onLibrary}<button class="secondary" onclick={onLibrary}>Your library</button>{/if}
      {#if onSample && offersSample(recent.length)}<button class="secondary" onclick={onSample}>Try it with a sample course</button>{/if}
      {#if onGuide}<button class="secondary" onclick={onGuide}>Open the Studio guide</button>{/if}
      {#if onGuideCopy}<button class="link" onclick={onGuideCopy}>Change a copy of the guide</button>{/if}
    </div>
    <p class="hint">
      A new course takes two questions: its name, and how many weeks it runs and what a typical week holds. To load a course, point at its folder: a Tutors course opens as it is,
      and a folder of your slides, notes and labs becomes a new course.
    </p>
    {#if onSettings}<button class="link" onclick={onSettings}>Settings</button>{/if}
  </div>
  {#if tutors}
    <aside class="side" aria-label="Tutors on this computer">
      <button class="secondary" disabled={tutors.opening !== null} onclick={tutors.onView}>{tutors.opening === null ? "View Tutors locally" : `${tutors.opening}…`}</button>
      <p class="hint">Tutors as your students see it, in a window of its own. It runs on this computer only, and lists the courses you have looked at in it.</p>
      {#if tutors.failed}<p class="notice" role="alert">{tutors.failed}</p>{/if}
    </aside>
  {/if}
</main>

<style>
  .home {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin: 0 0 var(--space-6);
  }
  p.home-line {
    margin: 0;
    flex: 1 1 12rem;
    font-size: var(--font-label);
    overflow-wrap: anywhere;
  }
  .secondary.small {
    min-height: 44px;
    padding: var(--space-2) var(--space-4);
    font-size: var(--font-label);
  }
  .side {
    width: min(240px, 100%);
    display: grid;
    gap: var(--space-2);
  }
  .side .hint {
    margin: 0;
    font-size: var(--font-caption);
  }
  h2 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  .notice {
    color: var(--ui-ink);
  }
  .recent {
    list-style: none;
    margin: 0 0 var(--space-6);
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }
  .recent:has(+ .forget-hint) {
    margin-bottom: var(--space-2);
  }
  .recent li {
    display: flex;
    align-items: stretch;
    gap: var(--space-2);
  }
  .forget {
    flex: none;
    min-height: 44px;
    min-width: 44px;
    padding: var(--space-2) var(--space-3);
    font: inherit;
    font-size: var(--font-label);
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--ui-muted);
    cursor: pointer;
  }
  .forget:hover {
    color: var(--ui-ink);
    border-color: var(--ui-border);
    background: var(--ui-raised);
  }
  p.forget-hint {
    margin: 0 0 var(--space-6);
    font-size: var(--font-caption);
  }
  .course {
    flex: 1;
    min-width: 0;
    width: 100%;
    min-height: 44px;
    display: grid;
    gap: var(--space-1);
    text-align: left;
    font: inherit;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
    cursor: pointer;
  }
  .course:hover {
    background: var(--ui-raised);
  }
  .name {
    font-weight: var(--weight-medium);
  }
  .path {
    font-size: var(--font-caption);
    color: var(--ui-muted);
    overflow-wrap: anywhere;
  }
  .link.inline {
    margin: 0 0 0 var(--space-2);
    min-height: 0;
    padding: 0;
    color: var(--ui-ink);
  }
  .link {
    margin-top: var(--space-4);
    padding: var(--space-2) 0;
    font: inherit;
    font-size: var(--font-label);
    border: none;
    background: none;
    color: var(--ui-muted);
    text-decoration: underline;
    cursor: pointer;
    min-height: 44px;
  }
  .start {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: var(--space-6);
    padding: var(--space-8);
  }
  .panel {
    max-width: 480px;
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
  p {
    margin: 0 0 var(--space-6);
    color: var(--ui-muted);
  }
  .hint {
    margin: var(--space-6) 0 0;
    font-size: var(--font-label);
  }
  .primary {
    font: inherit;
    font-size: var(--font-control);
    font-weight: var(--weight-medium);
    padding: var(--space-3) var(--space-5);
    border-radius: var(--radius-control);
    border: none;
    background: var(--ui-brand);
    color: var(--ui-on-brand);
    cursor: pointer;
  }
  .primary:hover {
    background: var(--ui-brand-hover);
  }
  .primary:active {
    background: var(--ui-brand-pressed);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }
  .secondary {
    font: inherit;
    font-size: var(--font-control);
    padding: var(--space-3) var(--space-5);
    border-radius: var(--radius-control);
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
    cursor: pointer;
  }
</style>
