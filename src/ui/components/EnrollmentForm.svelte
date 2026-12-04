<script lang="ts">
  import { ENROLLMENT_WORDS, studentLines, studentsFrom, type Enrollment } from "../../domain/enrollment.ts";

  interface Props {
    /** Reads who may see the course (STU-0540); read again whenever `reading` changes. */
    read: () => Promise<Enrollment>;
    /** Changes with each reading of the course, so the form shows what is there now. */
    reading: unknown;
    /** Asks for the plan; nothing changes until it is accepted (STU-0541 to STU-0543). */
    onSave: (wanted: Enrollment) => void;
  }
  let { read, reading, onSave }: Props = $props();

  let shown = $state(false);
  let signIn = $state(false);
  let hidden = $state(false);
  let educators = $state("");
  let students = $state("");
  $effect(() => {
    void reading;
    void read().then((found) => {
      signIn = found.signIn;
      hidden = found.hidden;
      educators = found.educators.join("\n");
      students = studentLines(found.students);
      shown = true;
    });
  });

  function save(event: SubmitEvent) {
    event.preventDefault();
    onSave({ signIn, hidden, educators: educators.split(/\r?\n/), students: studentsFrom(students) });
  }
</script>

{#if shown}
  <form class="enrollment" aria-labelledby="enrollment-title" onsubmit={save}>
    <h3 id="enrollment-title">{ENROLLMENT_WORDS.heading}</h3>
    <p class="hint">{ENROLLMENT_WORDS.lead}</p>
    <label class="check"><input type="checkbox" bind:checked={signIn} /><span>{ENROLLMENT_WORDS.signIn}</span></label>
    <label class="check"><input type="checkbox" bind:checked={hidden} /><span>{ENROLLMENT_WORDS.hidden}</span></label>
    <label>
      {ENROLLMENT_WORDS.educators}
      <textarea bind:value={educators} rows="3" spellcheck="false"></textarea>
      <span class="hint">{ENROLLMENT_WORDS.educatorsHint}</span>
    </label>
    <label>
      {ENROLLMENT_WORDS.students}
      <textarea bind:value={students} rows="6" spellcheck="false"></textarea>
      <span class="hint">{ENROLLMENT_WORDS.studentsHint}</span>
    </label>
    <div class="actions"><button class="quiet" type="submit">{ENROLLMENT_WORDS.save}</button></div>
  </form>
{/if}

<style>
  .enrollment {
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
  label {
    display: grid;
    gap: var(--space-1);
    font-size: var(--font-label);
    color: var(--ui-muted);
  }
  textarea {
    font: inherit;
    font-size: var(--font-control);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--ui-control-border);
    border-radius: var(--radius-control);
    background: var(--ui-surface);
    color: var(--ui-ink);
    resize: vertical;
  }
  .check {
    display: flex;
    gap: var(--space-2);
    align-items: start;
    color: var(--ui-ink);
  }
  .check input {
    margin-top: var(--space-1);
  }
  .hint {
    display: block;
    margin: 0;
    font-size: var(--font-caption);
    color: var(--ui-muted);
  }
  .actions {
    display: flex;
  }
  .quiet {
    font: inherit;
    font-size: var(--font-control);
    min-height: 44px;
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-control);
    border: 1px solid var(--ui-control-border);
    background: transparent;
    color: var(--ui-ink);
    cursor: pointer;
  }
</style>
