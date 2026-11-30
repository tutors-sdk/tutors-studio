<script lang="ts">
  import { publishChoices } from "../../domain/publish.ts";
  import type { HandOffPort, HandOffStatus } from "../../application/ports/hand-off.ts";
  import type { GitOutcome } from "../../application/ports/publish.ts";
  import { lecturerFindings, type Finding } from "../../domain/finding.ts";
  import type { FileOp, Plan } from "../../domain/plan.ts";
  import type { WaitingPlan } from "../../application/ports/agent-plans.ts";
  import type { ArrangePlan } from "../../application/ports/authoring.ts";
  import { publishingWords } from "../../domain/publishing-words.ts";
  import { checkNext } from "../../domain/publish.ts";
  import { labNameWords } from "../../domain/compose.ts";

  interface Props {
    /** Every finding, errors first, as the course map last checked them. */
    findings: Finding[];
    /** Advanced mode: name git and the files (ADR 0024). */
    advanced: boolean;
    /** What to call the place a finding names. */
    placeOf: (path: string) => string;
    /** Null in the browser preview, where Studio can't run git. */
    handOff: HandOffPort | null;
    onPlanFixAll: () => Promise<Plan | null>;
    /** The plan that renames labs in lab-… folders to Tutors' book-… (STU-0457); not ok when there are none. */
    onPlanLabNames?: () => Promise<ArrangePlan>;
    /** Applies a plan the lecturer accepted, then checks the course again. */
    onApply: (plan: Plan) => Promise<boolean>;
    onSelect: (path: string) => void;
    onPublish: () => void;
    onClose: () => void;
    /** Whether this copy can save and publish the course (the app; not the browser preview). */
    canPublish?: boolean;
    /** Whether the chosen remote assistant may read this course, asked here every time (ADR 0006); absent when none is chosen. */
    readPermission?: { name: string; allowed: boolean; set: (allowed: boolean) => void };
    /**
     * An assistant on this computer (ADRs 0051, 0052): the lecturer's switch for this course, and the plans an
     * assistant applied while Studio had it open, each changing nothing until accepted (STU-0205, STU-0206).
     * Absent in the browser preview.
     */
    agent?: { allowed: boolean; set: (allowed: boolean) => void; waiting: WaitingPlan[]; onAccept: (id: string) => void; onDecline: (id: string) => void };
    /** Advanced mode: offer the switches above. Without it, plans an assistant left waiting still show (STU-0306). */
    assistants?: boolean;
  }
  let {
    findings,
    advanced,
    placeOf,
    handOff,
    onPlanFixAll,
    onPlanLabNames,
    onApply,
    onSelect,
    onPublish,
    onClose,
    readPermission,
    agent,
    canPublish = false,
    assistants = true,
  }: Props = $props();

  // With Advanced off, a missing standard file isn't the lecturer's problem: it is added when they send (ADR 0027).
  const shown = $derived(advanced ? findings : lecturerFindings(findings));
  const errors = $derived(findings.filter((finding) => finding.severity === "error").length);
  const safe = $derived(shown.filter((finding) => finding.fix !== undefined).length);
  let pending = $state<Plan | null>(null);
  let status = $state<HandOffStatus | null>(null);
  let setupNeeded = $state(false);
  let message = $state("");
  let busy = $state(false);
  let outcome = $state<GitOutcome | null>(null);

  let labNames = $state<Plan | null>(null);

  // Read git's view again whenever the course map is checked again (after a plan is applied, say).
  $effect(() => {
    void findings;
    onPlanLabNames?.().then((found) => (labNames = found.ok ? found.plan : null));
    if (handOff) {
      handOff.status().then((found) => (status = found));
      handOff.planSetup().then((found) => (setupNeeded = found !== null));
    }
  });

  const words = $derived(publishingWords(advanced));
  const describe = (op: FileOp) => (op.op === "move" ? `Rename ${op.from} to ${op.to}` : `Write ${op.path}`);
  const ready = $derived(status !== null && status.git.isRepository && errors === 0 && (status.ignoresBuild || !advanced));
  const next = $derived(checkNext({ planOpen: pending !== null || (agent?.waiting.length ?? 0) > 0, safe, readyToPush: ready, errors, canPublish }));

  async function fixAll() {
    pending = await onPlanFixAll();
  }
  async function ignoreBuild() {
    if (handOff) pending = await handOff.planIgnoreBuild();
  }
  async function accept() {
    if (pending === null) return;
    const plan = pending;
    pending = null;
    await onApply(plan);
  }
  async function push() {
    if (!handOff) return;
    busy = true;
    outcome = null;
    // Pressing Send, with the sentence beside it saying so, is the acceptance of this plan (ADR 0027).
    const setup = advanced ? null : await handOff.planSetup();
    if (setup !== null && !(await onApply(setup))) {
      outcome = { ok: false, reason: words.setupFailed, detail: "" };
      busy = false;
      return;
    }
    outcome = await handOff.commitAndPush(message);
    busy = false;
    if (outcome.ok) message = "";
    status = await handOff.status();
  }
</script>

<section class="check" aria-labelledby="check-title">
  <p class="eyebrow">Check and publish</p>
  <h2 id="check-title">
    {errors === 0 ? "Ready to publish" : `${errors} ${errors === 1 ? "problem" : "problems"} to fix before publishing`}
  </h2>

  {#if errors === 0 && canPublish}
    <!-- A course that checks out goes straight on to the Publish screen (STU-0186). -->
    <div class="actions"><button class={next === "publish" ? "primary" : "quiet"} onclick={onPublish}>Preview and publish</button></div>
  {/if}

  {#if labNames}
    <!-- Labs in lab-… folders: Tutors opens a lab from its card only in a book-… folder (STU-0457). -->
    <div class="actions">
      <button class="quiet" onclick={() => (pending = labNames)}>{labNameWords.action(labNames.ops.length)}</button>
      <p class="help">{labNameWords.notice(labNames.ops.length)}</p>
    </div>
  {/if}

  {#if safe > 0}
    <div class="actions">
      <button class={next === "fix" ? "primary" : "quiet"} onclick={fixAll}>Fix all safe ({safe})</button>
      <p class="help">{words.fixHelp}</p>
    </div>
  {/if}

  {#if pending}
    <div class="plan" role="dialog" aria-modal="false" aria-labelledby="plan-title">
      <h3 id="plan-title">Before anything changes</h3>
      {#if publishChoices(advanced).handOff}
        <p>{pending.summary}:</p>
        <ul>
          {#each pending.ops as op (describe(op))}<li>{describe(op)}</li>{/each}
        </ul>
      {:else}
        <p>{words.planSummary(pending.ops.filter((op) => op.op === "move").length, pending.ops.filter((op) => op.op !== "move").length)}</p>
        <details>
          <summary>See exactly what changes</summary>
          <ul>
            {#each pending.ops as op (describe(op))}<li>{describe(op)}</li>{/each}
          </ul>
        </details>
      {/if}
      <div class="actions">
        <button class="primary" onclick={accept}>Make {pending.ops.length === 1 ? "this change" : "these changes"}</button>
        <button class="quiet" onclick={() => (pending = null)}>Cancel</button>
      </div>
    </div>
  {/if}

  {#each agent?.waiting ?? [] as entry, index (entry.id)}
    <div class="plan" role="dialog" aria-modal="false" aria-labelledby={`agent-plan-${entry.id}`}>
      <h3 id={`agent-plan-${entry.id}`}>An assistant asks to change this course</h3>
      <p>{entry.plan.summary}:</p>
      <ul>
        {#each entry.plan.ops as op (describe(op))}<li>{describe(op)}</li>{/each}
      </ul>
      <p class="help">Nothing has changed yet. The assistant can't change the course while Studio has it open, unless you accept.</p>
      <div class="actions">
        <button class={pending === null && index === 0 ? "primary" : "quiet"} onclick={() => agent?.onAccept(entry.id)}
          >Accept {entry.plan.ops.length === 1 ? "this change" : "these changes"}</button
        >
        <button class="quiet" onclick={() => agent?.onDecline(entry.id)}>Turn it down</button>
      </div>
    </div>
  {/each}

  {#if shown.length === 0}
    <p class="ok">Nothing to fix. Tutors will show every folder in this course.</p>
  {:else}
    <ul class="findings">
      {#each shown as finding (finding.rule + finding.path + finding.message)}
        <li class={finding.severity}>
          <button class="where" onclick={() => onSelect(finding.path)}>{placeOf(finding.path)}</button>
          <p>{finding.message}</p>
        </li>
      {/each}
    </ul>
  {/if}

  {#if readPermission && assistants}
    <div class="card">
      <h3>{readPermission.name}</h3>
      <label class="allow">
        <input type="checkbox" checked={readPermission.allowed} onchange={(event) => readPermission?.set(event.currentTarget.checked)} />
        Let {readPermission.name} read this course's problems to explain them and answer your questions
      </label>
      <p class="help">
        When you ask, Studio sends {readPermission.name} your question, the screen you're on and what the check found, including any names it mentions. It never sends your pages. Anthropic,
        not this computer, runs the model, so leave this off for a course whose names you can't share.
      </p>
    </div>
  {/if}

  {#if agent && assistants}
    <div class="card">
      <h3>An assistant on this computer</h3>
      <label class="allow">
        <input type="checkbox" checked={agent.allowed} onchange={(event) => agent?.set(event.currentTarget.checked)} />
        Let an assistant on this computer work on this course
      </label>
      <p class="help">
        An assistant such as Claude Code, given Studio's tools from its command line, can then read this course and propose changes. While Studio has the course open, each change
        waits here until you accept it. Turn this off and Studio refuses the assistant everything.
      </p>
    </div>
  {/if}

  <!-- The git hand-off is for people who keep the course in git: Advanced mode only (STU-0116). -->
  {#if advanced}
    <div class="card">
      <h3>{words.sendTitle}</h3>
      {#if handOff === null}
        <p class="note">{words.sendDesktopOnly}</p>
      {:else if status === null}
        <p class="note">{words.sendAsking}</p>
      {:else if !status.git.isRepository}
        <p>{words.notConnected}</p>
      {:else}
        <p>
          {#if advanced}Branch <strong>{status.git.branch ?? "unknown"}</strong>{status.git.remote ? `, pushed to ${status.git.remote}` : ", with no remote yet"}.{/if}
          {words.changes(status.git.changedFiles.length)}
        </p>
        {#if advanced && status.git.changedFiles.length > 0}
          <details>
            <summary>Changed files</summary>
            <ul class="files">
              {#each status.git.changedFiles as file (file)}<li>{file}</li>{/each}
            </ul>
          </details>
        {/if}
        {#if advanced && !status.ignoresBuild}
          <p class="blocked">The course's .gitignore doesn't leave out the generated json/ folder and the bin, so they would be committed. Add them first.</p>
          <div class="actions"><button class="quiet" onclick={ignoreBuild}>Leave json/ and the bin out of git</button></div>
        {/if}
        {#if errors > 0}
          <p class="blocked">{words.blocked(errors)}</p>
        {/if}
        <div class="row">
          <label for="commit-message">What changed</label>
          <input id="commit-message" bind:value={message} placeholder="Week 3 slides" disabled={!ready} />
        </div>
        {#if !advanced && setupNeeded}<p class="help">{words.willAddSetup}</p>{/if}
        <div class="actions">
          <button class={next === "push" ? "primary" : "quiet"} disabled={!ready || busy} onclick={push}>{busy ? words.sending : words.send}</button>
        </div>
        {#if outcome?.ok}
          <p class="result" role="status">{words.sent(outcome.summary)}</p>
        {:else if outcome}
          <div class="failure" role="alert">
            <p>{words.sendFailed(outcome.reason)}</p>
            {#if advanced}
              {#if outcome.detail}<pre>{outcome.detail}</pre>{/if}
            {:else}
              <details>
                <summary>Technical details</summary>
                <p>{outcome.reason}</p>
                {#if outcome.detail}<pre>{outcome.detail}</pre>{/if}
              </details>
            {/if}
          </div>
        {/if}
      {/if}
    </div>
  {/if}

  <button class="quiet close" onclick={onClose}>Back to the course</button>
</section>

<style>
  .check {
    display: grid;
    gap: var(--space-4);
    max-width: 44rem;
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
  .ok {
    color: var(--ui-success);
  }
  .findings,
  .files {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--space-3);
  }
  .files {
    gap: var(--space-1);
    margin-top: var(--space-2);
    font-size: var(--font-label);
  }
  .findings li {
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-left: 4px solid var(--ui-info);
    border-radius: var(--radius-card);
    padding: var(--space-4);
    display: grid;
    gap: var(--space-2);
  }
  .findings li.error {
    border-left-color: var(--ui-danger);
  }
  .findings li.warn {
    border-left-color: var(--ui-warning);
  }
  .where {
    justify-self: start;
    font: inherit;
    font-size: var(--font-label);
    font-weight: var(--weight-medium);
    padding: 0;
    border: none;
    background: none;
    color: var(--ui-ink);
    text-decoration: underline;
    cursor: pointer;
    overflow-wrap: anywhere;
    text-align: left;
  }
  .plan,
  .card {
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-card);
    padding: var(--space-5);
    display: grid;
    gap: var(--space-3);
  }
  .plan {
    border-color: var(--ui-brand);
  }
  .plan ul {
    margin: 0;
    padding-left: var(--space-5);
    overflow-wrap: anywhere;
  }
  .row,
  .actions {
    display: flex;
    gap: var(--space-3);
    align-items: center;
    flex-wrap: wrap;
  }
  label,
  .help,
  .note {
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  .blocked {
    font-size: var(--font-label);
    color: var(--ui-danger);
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
    flex: 1;
  }
  .allow {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    font-size: var(--font-body);
    color: var(--ui-ink);
  }
  .allow input {
    min-width: 0;
    flex: none;
    width: 1.25em;
    height: 1.25em;
  }
  summary {
    cursor: pointer;
    font-size: var(--font-label);
  }
  .result,
  .failure {
    padding: var(--space-4);
    border-radius: var(--radius-card);
    background: var(--ui-raised);
  }
  .failure {
    border-left: 4px solid var(--ui-danger);
    display: grid;
    gap: var(--space-2);
  }
  pre {
    margin: 0;
    font-size: var(--font-caption);
    white-space: pre-wrap;
    overflow-x: auto;
  }
  .primary,
  .quiet {
    font: inherit;
    font-size: var(--font-control);
    cursor: pointer;
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-control);
    min-height: 44px;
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
  .close {
    justify-self: start;
  }
</style>
