<script lang="ts">
  import type { AnswerProblem, CourseAnswers } from "../../domain/new-course.ts";
  import { defaultShape } from "../../domain/new-course.ts";
  import {
    checkStarter,
    KIND_WORDS,
    MAX_ITEMS,
    MAX_TOPICS,
    newItem,
    newTopic,
    pdfProblem,
    STARTER,
    STARTER_KINDS,
    starterCourse,
    type CardLook,
    type StarterCourse,
    type StarterItem,
    type StarterKind,
  } from "../../domain/starter-course.ts";
  import CoursePlace from "./CoursePlace.svelte";
  import LookPicker from "./LookPicker.svelte";
  import StarterCard from "./StarterCard.svelte";

  interface Props {
    /** The answers' problems, from the domain's checkAnswers; the same check the create step runs. */
    check: (answers: CourseAnswers) => AnswerProblem[];
    /** Creates the course, in `elsewhere` when the lecturer put it somewhere else; resolves to a reason when nothing was created. */
    onCreate: (answers: CourseAnswers, elsewhere?: string) => Promise<string | null>;
    onCancel: () => void;
    /** To the other ways of starting a course (STU-0478). */
    onMore: () => void;
    place?: { home: string | null; choose: () => Promise<string | null> };
  }
  let { check, onCreate, onCancel, onMore, place }: Props = $props();

  let step = $state(0);
  let name = $state("");
  let lecturer = $state("");
  let course = $state<StarterCourse>(starterCourse());
  let shown = $state<string[]>([]);
  let fileProblems = $state<Record<string, string>>({});
  let creating = $state(false);
  let failure = $state("");
  let elsewhere = $state<string | null>(null);

  const answers = (): CourseAnswers => ({ name, lecturer, weeks: course.topics.length, shape: defaultShape, project: false, starter: $state.snapshot(course) as StarterCourse });
  const last = $derived(step === STARTER.steps.length - 1);
  const noPdf = $derived(course.topics.flatMap((topic) => topic.items).filter((item) => item.kind !== "link" && item.pdf === null).length);

  /** The problems this step answers for: the name first, then the topics, then everything in them (STU-0487). */
  function problemsHere(): string[] {
    if (step === 0)
      return check(answers())
        .filter((problem) => problem.field === "name")
        .map((problem) => problem.message);
    const all = checkStarter(course);
    return (step === 1 ? all.filter((problem) => problem.item === null) : all).map((problem) => problem.message);
  }

  async function next(event: SubmitEvent) {
    event.preventDefault();
    shown = problemsHere();
    if (shown.length > 0) return;
    if (!last) {
      step++;
      return;
    }
    creating = true;
    failure = (await onCreate(answers(), ...(elsewhere === null ? [] : [elsewhere]))) ?? "";
    creating = false;
  }

  const setTopicLook = (t: number, look: CardLook) => (course.topics[t].look = look);
  const setItemLook = (t: number, i: number, look: CardLook) => (course.topics[t].items[i].look = look);
  const addTopic = () => course.topics.push(newTopic(course.topics.length + 1));
  const removeTopic = (t: number) => course.topics.splice(t, 1);
  const addItem = (t: number, kind: StarterKind) => course.topics[t].items.push(newItem(kind));
  const removeItem = (t: number, i: number) => course.topics[t].items.splice(i, 1);

  /** A PDF for slides or a lab sheet, chosen or dropped on its card (STU-0486 refuses anything else). */
  async function takePdf(item: StarterItem, key: string, file: File | undefined) {
    if (!file) return;
    const dropped = { path: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
    const problem = pdfProblem(dropped);
    fileProblems[key] = problem ?? "";
    if (problem === null) item.pdf = dropped;
  }
  const dropOn = (item: StarterItem, key: string) => (event: DragEvent) => {
    event.preventDefault();
    void takePdf(item, key, event.dataTransfer?.files[0]);
  };
  const pdfLine = (item: StarterItem) => (item.pdf === null ? STARTER.items.noPdf : item.pdf.path.slice(item.pdf.path.lastIndexOf("/") + 1));
</script>

<main class="start">
  <form class="panel" onsubmit={next} novalidate aria-labelledby="wizard-step">
    <p class="eyebrow">{STARTER.title} · {step + 1} of {STARTER.steps.length} · {STARTER.steps[step]}</p>

    {#if step === 0}
      <h1 id="wizard-step">{STARTER.course.heading}</h1>
      <p class="lead">{STARTER.lead}</p>
      <div class="split">
        <div class="fields">
          <label for="starter-name">{STARTER.course.name}</label>
          <input id="starter-name" bind:value={name} placeholder="Programming Fundamentals" />
          <label for="starter-lecturer">{STARTER.course.lecturer} <span class="optional">(optional)</span></label>
          <input id="starter-lecturer" bind:value={lecturer} placeholder="Your name, as students see it" />
        </div>
        <StarterCard kind="course" band={STARTER.course.look} title={name} summary={lecturer} look={course.look}>
          <LookPicker look={course.look} what="the course" onLook={(look) => (course.look = look)} />
        </StarterCard>
      </div>
      <button type="button" class="link" onclick={onMore}>{STARTER.more}</button>
    {:else if step === 1}
      <h1 id="wizard-step">{STARTER.topics.heading}</h1>
      <p class="lead">{STARTER.topics.line}</p>
      <div class="cards">
        {#each course.topics as topic, t (t)}
          <StarterCard kind="topic" band={`Topic ${t + 1}`} title={topic.title} summary={topic.summary} look={topic.look}>
            <input aria-label={`${STARTER.topics.title} ${t + 1}`} bind:value={topic.title} placeholder={STARTER.topics.title} />
            <input aria-label={`${STARTER.topics.summary}, topic ${t + 1}`} bind:value={topic.summary} placeholder={STARTER.topics.summary} />
            <LookPicker look={topic.look} what={`topic ${t + 1}`} onLook={(look) => setTopicLook(t, look)} />
            {#if course.topics.length > 1}<button type="button" class="quiet" onclick={() => removeTopic(t)}>{STARTER.topics.remove}</button>{/if}
          </StarterCard>
        {/each}
        {#if course.topics.length < MAX_TOPICS}<button type="button" class="add-card" onclick={addTopic}>+ {STARTER.topics.add}</button>{/if}
      </div>
    {:else if step === 2}
      <h1 id="wizard-step">{STARTER.items.heading}</h1>
      <p class="lead">{STARTER.items.line}</p>
      {#each course.topics as topic, t (t)}
        <section class="topic" aria-labelledby={`topic-${t}`}>
          <h2 id={`topic-${t}`}>{topic.title.trim() || `Topic ${t + 1}`}</h2>
          <div class="cards">
            {#each topic.items as item, i (i)}
              {@const key = `${t}-${i}`}
              <div
                class="drop"
                role="group"
                aria-label={`${KIND_WORDS[item.kind].name} in ${topic.title}`}
                ondragover={(event) => event.preventDefault()}
                ondrop={dropOn(item, key)}
              >
                <StarterCard kind={item.kind} band={KIND_WORDS[item.kind].name} title={item.title} summary={item.summary} look={item.look}>
                  <input
                    aria-label={`${STARTER.items.title}, ${KIND_WORDS[item.kind].name.toLowerCase()} ${i + 1} in topic ${t + 1}`}
                    bind:value={item.title}
                    placeholder={STARTER.items.title}
                  />
                  <input
                    aria-label={`${STARTER.items.summary}, ${KIND_WORDS[item.kind].name.toLowerCase()} ${i + 1} in topic ${t + 1}`}
                    bind:value={item.summary}
                    placeholder={STARTER.items.summary}
                  />
                  {#if item.kind === "link"}
                    <input type="url" aria-label={`${STARTER.items.url}, topic ${t + 1}`} bind:value={item.url} placeholder="https://" />
                  {:else}
                    <label class="pdf">
                      <span class="pdf-button">{item.pdf === null ? STARTER.items.addPdf : STARTER.items.changePdf}</span>
                      <input type="file" accept=".pdf,application/pdf" onchange={(event) => takePdf(item, key, event.currentTarget.files?.[0])} />
                    </label>
                    <p class="pdf-line">{pdfLine(item)}</p>
                    {#if fileProblems[key]}<p class="problem" role="alert">{fileProblems[key]}</p>{/if}
                  {/if}
                  <LookPicker look={item.look} what={`${item.title || KIND_WORDS[item.kind].name} in topic ${t + 1}`} onLook={(look) => setItemLook(t, i, look)} />
                  <button type="button" class="quiet" onclick={() => removeItem(t, i)}>{STARTER.items.remove}</button>
                </StarterCard>
              </div>
            {/each}
          </div>
          {#if topic.items.length < MAX_ITEMS}
            <div class="adds">
              {#each STARTER_KINDS as kind (kind)}
                <button type="button" class="secondary" title={KIND_WORDS[kind].about} onclick={() => addItem(t, kind)}>+ {KIND_WORDS[kind].add}</button>
              {/each}
            </div>
          {/if}
        </section>
      {/each}
    {:else}
      <h1 id="wizard-step">{STARTER.check.heading}</h1>
      <p class="lead">{STARTER.check.line}</p>
      <div class="cards">
        <StarterCard kind="course" band="Course" title={name} summary={lecturer} look={course.look} />
      </div>
      {#each course.topics as topic, t (t)}
        <section class="topic" aria-label={topic.title}>
          <div class="cards">
            <StarterCard kind="topic" band={`Topic ${t + 1}`} title={topic.title} summary={topic.summary} look={topic.look} />
            {#each topic.items as item, i (i)}
              <StarterCard
                kind={item.kind}
                band={KIND_WORDS[item.kind].name}
                title={item.title}
                summary={item.summary || (item.kind === "link" ? item.url : pdfLine(item))}
                look={item.look}
              />
            {/each}
          </div>
        </section>
      {/each}
      {#if noPdf > 0}
        <p class="hint">{noPdf === 1 ? "One card has" : `${noPdf} cards have`} no PDF yet. Check and publish will remind you, and each card has a button to add it.</p>
      {/if}
      {#if place}<CoursePlace {place} {name} bind:elsewhere />{/if}
    {/if}

    {#each shown as problem (problem)}<p class="problem" role="alert">{problem}</p>{/each}
    {#if failure}<p class="problem" role="alert">{failure}</p>{/if}

    <div class="actions">
      <button type="button" class="secondary" onclick={() => ((shown = []), step === 0 ? onCancel() : step--)}>{step === 0 ? "Cancel" : STARTER.back}</button>
      <button type="submit" class="primary" disabled={creating}>{!last ? STARTER.next : creating ? STARTER.creating : STARTER.create}</button>
    </div>
  </form>
</main>

<style>
  .start {
    display: grid;
    justify-items: center;
    align-items: start;
    padding: var(--space-8);
    overflow-y: auto;
  }
  .panel {
    width: min(100%, 1080px);
    background: var(--ui-surface);
    border: 1px solid var(--ui-border);
    border-radius: var(--radius-panel);
    padding: var(--space-10);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    box-sizing: border-box;
  }
  .eyebrow {
    margin: 0;
    color: var(--ui-muted);
    font-size: var(--font-caption);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  h1 {
    margin: 0;
    font-size: var(--font-heading);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-heading);
  }
  h2 {
    margin: 0;
    font-size: var(--font-section);
    font-weight: var(--weight-semibold);
  }
  .lead {
    margin: 0 0 var(--space-2);
    color: var(--ui-muted);
    max-width: 68ch;
  }
  .split {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-8);
    align-items: flex-start;
  }
  .fields {
    flex: 1 1 280px;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  label {
    margin-top: var(--space-2);
    font-size: var(--font-label);
    font-weight: var(--weight-medium);
  }
  .optional,
  .hint {
    color: var(--ui-muted);
    font-weight: var(--weight-regular);
  }
  .hint {
    margin: var(--space-2) 0 0;
    font-size: var(--font-label);
  }
  input:not([type="file"]) {
    font: inherit;
    font-size: var(--font-label);
    min-height: 40px;
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-canvas);
    color: var(--ui-ink);
    max-width: 420px;
    box-sizing: border-box;
  }
  .fields input {
    min-height: 44px;
    font-size: var(--font-body);
  }
  .cards {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
  }
  .topic {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--ui-border);
  }
  .add-card {
    width: 220px;
    min-height: 300px;
    font: inherit;
    font-weight: var(--weight-medium);
    border: 1px dashed var(--ui-control-border);
    border-radius: var(--radius-card);
    background: transparent;
    color: var(--ui-ink);
    cursor: pointer;
  }
  .adds {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .pdf {
    margin: 0;
    position: relative;
    display: inline-flex;
  }
  .pdf input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .pdf-button {
    font-size: var(--font-label);
    font-weight: var(--weight-medium);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
  }
  .pdf:focus-within .pdf-button {
    outline: 2px solid var(--ui-focus);
    outline-offset: 2px;
  }
  .pdf-line {
    margin: 0;
    font-size: var(--font-caption);
    color: var(--ui-muted);
    overflow-wrap: anywhere;
  }
  .quiet,
  .link {
    align-self: flex-start;
    font: inherit;
    font-size: var(--font-label);
    padding: 0;
    border: none;
    background: none;
    color: var(--ui-ink);
    text-decoration: underline;
    cursor: pointer;
  }
  .problem {
    margin: 0;
    color: var(--ui-danger);
    font-size: var(--font-label);
  }
  .actions {
    display: flex;
    justify-content: space-between;
    margin-top: var(--space-6);
  }
  .primary,
  .secondary {
    font: inherit;
    font-size: var(--font-control);
    padding: var(--space-3) var(--space-5);
    border-radius: var(--radius-control);
    cursor: pointer;
  }
  .adds .secondary {
    padding: var(--space-2) var(--space-4);
  }
  .primary {
    font-weight: var(--weight-medium);
    border: none;
    background: var(--ui-brand);
    color: var(--ui-on-brand);
  }
  .primary:hover {
    background: var(--ui-brand-hover);
  }
  .primary:disabled {
    background: var(--ui-disabled-ink);
    cursor: progress;
  }
  .secondary {
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
  }
</style>
