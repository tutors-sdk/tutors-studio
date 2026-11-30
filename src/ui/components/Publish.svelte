<script lang="ts">
  import { untrack } from "svelte";
  import type { PublishingPort } from "../../application/ports/publishing.ts";
  import { isNetlifySiteName, NETLIFY_COMING_SOON, NETLIFY_READY, netlifySiteFor, publishChoices, readerLinkFor } from "../../domain/publish.ts";
  import { publishingWords } from "../../domain/publishing-words.ts";
  import { publishedOn } from "../../domain/changes.ts";
  import type { LiveTutorsPort } from "../../application/ports/live-tutors.ts";
  import LiveTutors from "./LiveTutors.svelte";

  interface Props {
    /** Null in the browser preview, where Studio can't run the generator. */
    publishing: PublishingPort | null;
    courseName: string;
    /** Advanced mode: name the tools and the host, and offer Save as a website (ADR 0024, STU-0116). */
    advanced: boolean;
    errors: number;
    openLink: (url: string) => void;
    /** A folder the lecturer picks, and showing a saved file in its folder; absent in the browser preview. */
    folders?: { choose: (title: string) => Promise<string | null>; show: (path: string) => void };
    /** Heard after Save or Publish wrote the standard setup, so the course map shows it. */
    onSaved?: () => void;
    /** Opens Settings, where the lecturer signs in to the host (STU-0114). */
    onSettings?: () => void;
    /** The course live in Tutors on this computer (ADR 0042), with its link and last problem kept by the app; absent in the browser preview. */
    /** Said beside the preview when tutors.dev runs a newer Tutors than the one inside Studio (STU-0221). */
    ahead?: string | null;
    live?: { port: LiveTutorsPort; link: string | null; problem: string | null; onLive: (link: string | null) => void } | null;
    /** Whether Netlify is offered; until it is ready, the screen says it is coming soon (STU-0418). */
    netlify?: boolean;
    onClose: () => void;
  }
  let { publishing, courseName, advanced, errors, openLink, folders, onSaved, onSettings, live = null, ahead = null, netlify = NETLIFY_READY, onClose }: Props = $props();

  type Outcome = { ok: true; lines: string[]; link?: string; show?: boolean } | { ok: false; reason: string; detail: string };
  let busy = $state<"" | "save" | "publish" | "website">("");
  let steps = $state<string[]>([]);
  let outcome = $state<Outcome | null>(null);
  let host = $state<{ name: string; signedIn: boolean } | null>(null);
  /** The site this course was published as before; null until its first publish (STU-0113). */
  let remembered = $state<string | null | undefined>(undefined);
  // A suggestion the lecturer then edits; the panel is rebuilt for each course it opens on.
  let site = $state(untrack(() => netlifySiteFor(courseName)));
  /** What changed since the last publish, and when that was (feature 8); null before the first. */
  let changes = $state<{ at: string; lines: string[] } | null>(null);
  const loadChanges = () => publishing?.changes().then((found) => (changes = found));
  let siteOk = $derived(isNetlifySiteName(site));
  const words = $derived(publishingWords(advanced, host?.name));

  $effect(() => {
    if (!publishing || !netlify) return;
    void publishing.host().then((found) => (host = found));
    void publishing.site().then((found) => {
      remembered = found;
      if (found !== null) site = found;
    });
    void loadChanges();
  });

  const progress = (step: string) => (steps = [...steps, step]);
  const begin = (what: "save" | "publish" | "website") => {
    busy = what;
    steps = [];
    outcome = null;
  };

  async function save() {
    if (!publishing) return;
    begin("save");
    // Pressing Save, with the sentence beside it saying the setup is added, accepts that plan (ADR 0030).
    const result = await publishing.save(progress);
    outcome = result.ok
      ? {
          ok: true,
          lines: [
            "Your course is compliant and saved in its own folder: it passes the Tutors rules and has the setup Tutors expects.",
            ...(result.added.length > 0 ? [`Studio added the setup Tutors expects: ${result.added.join(" and ")}.`] : []),
            ...(result.warnings > 0 ? [`${result.warnings} suggestion${result.warnings === 1 ? "" : "s"} under Check to look at when you have time; none stops it.`] : []),
          ],
        }
      : result;
    busy = "";
    if (result.ok && result.added.length > 0) onSaved?.();
  }

  async function saveWebsite() {
    if (!publishing || !folders) return;
    const parent = await folders.choose("Choose where to save the course's website");
    if (parent === null) return;
    begin("website");
    const result = await publishing.saveWebsite(parent, courseName, progress);
    outcome = result.ok
      ? {
          ok: true,
          lines: [`Your course is saved as a website in ${result.folder}. Open index.html in any browser, or copy the folder to any web host.`],
          link: result.page,
          show: true,
        }
      : result;
    busy = "";
  }

  /** The one deploy button: save with the setup, check, build and put online, then remember the site (feature 7). */
  async function publish() {
    if (!publishing || !siteOk) return;
    begin("publish");
    const result = await publishing.publish(site, progress);
    outcome = result.ok
      ? {
          ok: true,
          // Outside Advanced mode the card above now links to where students read it, so the link isn't repeated.
          lines: [words.published(result.siteUrl, result.uploaded), ...(advanced ? ["Students read it at"] : [])],
          link: advanced ? result.readerUrl : undefined,
        }
      : result;
    busy = "";
    if (result.ok) {
      remembered = site;
      onSaved?.();
      void loadChanges();
    }
  }
</script>

{#snippet sinceLast()}
  {#if changes !== null}
    <div class="changes">
      <p class="help">Last published on {publishedOn(changes.at)}. Since then:</p>
      <ul>
        {#each changes.lines as line (line)}<li>{line}</li>{/each}
      </ul>
    </div>
  {/if}
{/snippet}

<section class="publish" aria-labelledby="publish-title">
  <p class="eyebrow">Publish</p>
  <h2 id="publish-title">{netlify ? "Put your course online for your students" : "Get your course ready for your students"}</h2>

  {#if publishing === null}
    <p class="note">{words.publishDesktopOnly}</p>
  {:else if !netlify}
    <div class="card soon">
      <h3>{NETLIFY_COMING_SOON.title} <span class="badge">{NETLIFY_COMING_SOON.badge}</span></h3>
      <p class="help">{NETLIFY_COMING_SOON.about}</p>
    </div>
  {:else}
    <div class="card">
      {#if host !== null && !host.signedIn}
        <h3>Sign in to {host.name} once</h3>
        <p>Studio puts your course online through {host.name}. Sign in under Settings, Accounts, then come back here; you only do this once.</p>
        <div class="actions"><button class="primary" onclick={() => onSettings?.()}>Sign in under Settings</button></div>
      {:else if remembered === null || advanced}
        <h3>{remembered === null ? "Choose your course's address" : `On ${host?.name ?? "Netlify"}`}</h3>
        {#if remembered !== null}{@render sinceLast()}{/if}
        <div class="row">
          <label for="netlify-site">{words.addressLabel}</label>
          <input id="netlify-site" bind:value={site} aria-describedby="site-help" aria-invalid={!siteOk} />
        </div>
        <p id="site-help" class="help">
          {siteOk ? `Students will read it at tutors.dev/course/${site}.` : "Use lower-case letters, digits and single hyphens, like web-dev-2026."}
        </p>
        {#if errors > 0}<p class="blocked">{words.blocked(errors)}</p>{/if}
        <div class="actions">
          <button class="primary" disabled={busy !== "" || !siteOk || errors > 0} onclick={publish}
            >{busy === "publish" ? "Publishing…" : remembered === null ? words.publishButton : "Publish changes"}</button
          >
        </div>
      {:else if remembered !== undefined}
        <h3>Your course is online</h3>
        {@render sinceLast()}
        {#if errors > 0}<p class="blocked">{words.blocked(errors)}</p>{/if}
        <div class="actions">
          <button class="primary" disabled={busy !== "" || errors > 0} onclick={publish}>{busy === "publish" ? "Publishing…" : "Publish changes"}</button>
          <button class="link" onclick={() => openLink(readerLinkFor(remembered!))}>{readerLinkFor(remembered)}</button>
        </div>
      {/if}
      <p class="help">Publishing saves the course in its own folder with the setup Tutors expects, checks it, and only then puts it online.</p>
    </div>
  {/if}
  {#if publishing !== null}
    <div class="card" class:quiet-card={netlify}>
      <h3>{netlify ? "Just save it on this computer" : "Save it on this computer"}</h3>
      <p class="help">Checks the course and adds any setup Tutors expects that is missing, in the course's own folder. Nothing goes online.</p>
      <div class="actions">
        <!-- With Netlify coming soon, saving is the one next action on this screen, so it is the teal one (DESIGN.md). -->
        <button class={netlify ? "quiet" : "primary"} disabled={busy !== "" || errors > 0} onclick={save}>{busy === "save" ? "Saving…" : "Save the course"}</button>
      </div>
    </div>

    {#if live && folders}
      {#if ahead}<p class="ahead" role="note">{ahead}</p>{/if}
      <LiveTutors live={live.port} link={live.link} problem={live.problem} choose={folders.choose} {openLink} onLive={live.onLive} />
    {/if}

    {#if folders && publishChoices(advanced).website}
      <div class="card quiet-card">
        <h3>As a website on this computer</h3>
        <p class="help">
          Studio saves the whole course as a folder of web pages. It opens in any browser without the internet reader, and you can keep it, share it, or put it on any web host.
        </p>
        <div class="actions">
          <button class="quiet" disabled={busy !== "" || errors > 0} onclick={saveWebsite}>{busy === "website" ? "Saving…" : "Save as a website…"}</button>
        </div>
      </div>
    {/if}

    {#if steps.length > 0}
      <ol class="steps" aria-live="polite">
        {#each steps as step, i (i)}<li>{step}{i === steps.length - 1 && busy !== "" ? "…" : ""}</li>{/each}
      </ol>
    {/if}
    {#if outcome?.ok}
      <div class="result" role="status">
        {#each outcome.lines as line (line)}<p>{line}</p>{/each}
        {#if outcome.link !== undefined && outcome.show}
          {@const link = outcome.link}
          <button class="link" onclick={() => folders?.show(link)}>Show it in its folder</button>
        {:else if outcome.link !== undefined}
          {@const link = outcome.link}
          <button class="link" onclick={() => openLink(link)}>{link}</button>
        {/if}
      </div>
    {:else if outcome}
      <div class="failure" role="alert">
        <p>{outcome.reason}</p>
        {#if outcome.detail}
          {#if advanced}<pre>{outcome.detail}</pre>{:else}<details>
              <summary>Technical details</summary>
              <pre>{outcome.detail}</pre>
            </details>{/if}
        {/if}
      </div>
    {/if}
  {/if}
  <button class="quiet close" onclick={onClose}>Back to the course</button>
</section>

<style>
  .publish {
    display: grid;
    gap: var(--space-4);
    max-width: 44rem;
  }
  .quiet-card {
    background: transparent;
  }
  .eyebrow {
    margin: 0;
    color: var(--ui-muted);
    font-size: var(--font-caption);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  h2 {
    margin: 0;
    font-size: var(--font-title);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-heading);
  }
  h3 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  p {
    margin: 0;
  }
  .card {
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    padding: var(--space-5);
    display: grid;
    gap: var(--space-3);
  }
  .card.soon {
    background: transparent;
    border-style: dashed;
  }
  .badge {
    margin-left: var(--space-2);
    padding: 0 var(--space-2);
    border-radius: var(--radius-control);
    background: var(--ui-raised);
    color: var(--ui-muted);
    font-size: var(--font-caption);
    font-weight: var(--weight-medium);
  }
  .row {
    display: flex;
    gap: var(--space-3);
    align-items: center;
    flex-wrap: wrap;
  }
  label {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  input {
    font: inherit;
    font-size: var(--font-control);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
    min-width: 16rem;
  }
  input[aria-invalid="true"] {
    border-color: var(--ui-danger);
  }
  .help,
  .note {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .blocked {
    font-size: var(--font-label);
    color: var(--ui-danger);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }
  .changes ul {
    margin: var(--space-1) 0 0;
    padding-left: var(--space-5);
    font-size: var(--font-label);
  }
  .steps {
    margin: 0;
    padding-left: var(--space-5);
    color: var(--ui-muted);
    font-size: var(--font-label);
  }
  .result,
  .failure {
    padding: var(--space-4);
    border-radius: var(--radius-card);
    background: var(--ui-raised);
    display: grid;
    gap: var(--space-2);
  }
  .failure {
    border-left: 4px solid var(--ui-danger);
  }
  pre {
    margin: 0;
    font-size: var(--font-caption);
    white-space: pre-wrap;
    overflow-x: auto;
  }
  .primary,
  .quiet,
  .link {
    font: inherit;
    font-size: var(--font-control);
    cursor: pointer;
  }
  .primary,
  .quiet {
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-control);
  }
  .primary {
    border: none;
    background: var(--ui-brand);
    color: var(--ui-on-brand);
  }
  .primary:hover:not(:disabled) {
    background: var(--ui-brand-hover);
  }
  .quiet {
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
  }
  button:disabled {
    cursor: default;
    color: var(--ui-disabled-ink);
  }
  .primary:disabled {
    background: var(--ui-raised);
  }
  .link {
    justify-self: start;
    padding: 0;
    border: none;
    background: none;
    color: var(--ui-brand);
    text-decoration: underline;
  }
  .close {
    justify-self: start;
  }
  .ahead {
    margin: 0 0 var(--space-3);
    color: var(--ui-muted);
    font-size: var(--font-label);
  }
</style>
