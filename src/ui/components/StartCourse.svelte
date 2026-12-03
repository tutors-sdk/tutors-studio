<script lang="ts">
  import { untrack } from "svelte";
  import { offersSample, type AnswerProblem, type CourseAnswers } from "../../domain/new-course.ts";
  import { firstWayToStart } from "../../domain/starter-course.ts";
  import NewCourse from "./NewCourse.svelte";
  import StarterWizard from "./StarterWizard.svelte";

  interface Props {
    check: (answers: CourseAnswers) => AnswerProblem[];
    onCreate: (answers: CourseAnswers, guided: boolean, elsewhere?: string) => Promise<string | null>;
    onCancel: () => void;
    /** How many courses Studio's list holds: with none yet, the other ways offer the guide first. */
    courses: number;
    place?: { home: string | null; choose: () => Promise<string | null> };
    /** Advanced mode opens New course on the other ways of starting; everyone else meets the starter wizard first (STU-0478). */
    advanced: boolean;
  }
  let { check, onCreate, onCancel, courses, place, advanced }: Props = $props();

  let way = $state(untrack(() => firstWayToStart(advanced)));
</script>

{#if way === "starter"}
  <StarterWizard {check} onCreate={(answers, elsewhere) => onCreate(answers, false, elsewhere)} {onCancel} {place} onMore={() => (way = "more")} />
{:else}
  <NewCourse {check} {onCreate} {onCancel} guidedFirst={offersSample(courses)} {place} onSimple={() => (way = "starter")} />
{/if}
