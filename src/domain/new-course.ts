import { slugify } from "./slug.ts";
import { exampleById } from "./example-courses.ts";
import { TEMPLATE_LENGTHS, templateById, type TemplateId } from "./templates.ts";
import { checkStarter, STARTER, type StarterCourse } from "./starter-course.ts";

/**
 * Guided course creation (ADR 0012): two questions, not a hundred decisions. The lecturer names the course,
 * then says how a teaching week breaks down; the folders follow from that, never configured. No dates: a
 * course starts undated, and the lecturer adds a calendar when they want one (Leigh, 2026-11-09).
 */
export interface CourseAnswers {
  /** 1. What is the course called, and who teaches it? */
  name: string;
  lecturer: string;
  /** 2. How does a teaching week break down? How many weeks, what each week holds, and whether students build a project. */
  weeks: number;
  shape: WeekShape;
  project: boolean;
  /** A starter template to begin from instead of the shaped week (ADR 0039); its own week replaces `shape` and `project`. */
  template?: TemplateId;
  /** A reference course to start from (ADR 0041): its own weeks replace `weeks`, `shape` and `project`. */
  example?: string;
  /** A course made in the starter wizard (ADR 0079): its topics and their cards replace `weeks`, `shape` and `project`. */
  starter?: StarterCourse;
}

/** How many lectures, labs and readings each teaching week holds. */
export interface WeekShape {
  lectures: number;
  labs: number;
  readings: number;
}

export const MAX_PER_WEEK = 5;

/** The week a new course starts from, before the lecturer changes it: a lecture and a lab. */
export const defaultShape: WeekShape = { lectures: 1, labs: 1, readings: 0 };

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "2 lectures, 1 lab and 1 reading", leaving out the kinds a week doesn't have. */
export function describeShape(shape: WeekShape): string {
  const parts = [
    shape.lectures > 0 ? counted(shape.lectures, "lecture", "lectures") : "",
    shape.labs > 0 ? counted(shape.labs, "lab", "labs") : "",
    shape.readings > 0 ? counted(shape.readings, "reading", "readings") : "",
  ].filter((part) => part !== "");
  return parts.length <= 1 ? (parts[0] ?? "nothing") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** What each weekly topic holds for a shape, in teaching order, titled the way tutors-create titles a pattern's items ({n} is the week). */
export function weekItems(shape: WeekShape): { kind: "talk" | "lab" | "note"; title: string }[] {
  const many = (count: number, kind: "talk" | "lab" | "note", word: string) =>
    Array.from({ length: count }, (_, i) => ({ kind, title: count === 1 ? `Week {n} ${word}` : `Week {n} ${word} ${i + 1}` }));
  return [...many(shape.lectures, "talk", "lecture"), ...many(shape.labs, "lab", "lab"), ...many(shape.readings, "note", "reading")];
}

export type AnswerField = "name" | "weeks" | "shape" | "template" | "topics";

export interface AnswerProblem {
  field: AnswerField;
  /** What to change, for the lecturer. */
  message: string;
}

export const MAX_WEEKS = 52;

/** The sample course a first run offers (STU-0210, STU-0211): Web Development II's weeks and titles, with no content. */
export const SAMPLE_COURSE: CourseAnswers = { name: "Sample course", lecturer: "", weeks: 12, shape: defaultShape, project: false, example: "web-dev-2" };
/** What Studio says as the sample opens. */
export const SAMPLE_NOTICE = "This is a sample course to try Studio on. Change anything in it: your own courses are separate.";
/** The start screen offers the sample while Studio's list of courses is empty: a first run. */
export const offersSample = (courses: number): boolean => courses === 0;

/** The folder the new course is created in: the name as Tutors names folders. */
export const courseFolderName = (answers: Pick<CourseAnswers, "name">): string => slugify(answers.name);

/** The new course's own folder inside `parent`, written with the separator the parent already uses (STU-0465). */
export function coursePath(parent: string, answers: Pick<CourseAnswers, "name">): string {
  const separator = parent.includes("\\") && !parent.includes("/") ? "\\" : "/";
  return `${parent.replace(/[\\/]+$/, "")}${separator}${courseFolderName(answers)}`;
}

/** What New course says about where the course goes, and the way to put it somewhere else (STU-0465, STU-0464). */
export const WHERE_WORDS = {
  elsewhere: "Put it somewhere else…",
  chooser: "Choose where to put this course's folder",
  backHome: "Put it in the home folder",
} as const;

/** The line on New course's last step naming the folder Studio will make (STU-0465); `parent` is null while no home folder is set. */
export const whereLine = (parent: string | null, answers: Pick<CourseAnswers, "name">): string =>
  parent === null
    ? `Studio has no home folder yet: it will ask where your courses live, keep that as home, and make ${courseFolderName(answers)} there.`
    : `Studio will make the folder ${coursePath(parent, answers)}.`;

/** Every answer that has to change before a course can be created, each naming its field. */
export function checkAnswers(answers: CourseAnswers): AnswerProblem[] {
  const problems: AnswerProblem[] = [];
  if (courseFolderName(answers) === "") problems.push({ field: "name", message: "Give the course a name with at least one letter or number." });
  if (answers.starter !== undefined) return [...problems, ...checkStarter(answers.starter).map((problem) => ({ field: "topics" as const, message: problem.message }))];
  if (answers.example !== undefined) {
    if (exampleById(answers.example) === undefined) problems.push({ field: "template", message: "Pick one of the reference courses Studio offers." });
    return problems;
  }
  if (answers.template !== undefined) {
    if (templateById(answers.template) === undefined) problems.push({ field: "template", message: "Pick one of the templates Studio offers." });
    if (!(TEMPLATE_LENGTHS as readonly number[]).includes(answers.weeks))
      problems.push({ field: "weeks", message: `A template runs for ${TEMPLATE_LENGTHS.slice(0, -1).join(", ")} or ${TEMPLATE_LENGTHS[TEMPLATE_LENGTHS.length - 1]} weeks.` });
    return problems;
  }
  if (!(Number.isInteger(answers.weeks) && answers.weeks >= 1 && answers.weeks <= MAX_WEEKS))
    problems.push({ field: "weeks", message: `Teaching weeks must be a whole number from 1 to ${MAX_WEEKS}.` });
  const counts = [answers.shape.lectures, answers.shape.labs, answers.shape.readings];
  if (!counts.every((count) => Number.isInteger(count) && count >= 0 && count <= MAX_PER_WEEK))
    problems.push({ field: "shape", message: `Each week can hold from 0 to ${MAX_PER_WEEK} lectures, labs and readings, as whole numbers.` });
  else if (counts.every((count) => count === 0)) problems.push({ field: "shape", message: "A week needs at least one lecture, lab or reading." });
  return problems;
}

/** What Studio says as a new course opens: a starter course's topics are cards (ADR 0079); a shaped course's weeks are ready. */
export const createdNotice = (answers: Pick<CourseAnswers, "starter">, name: string): string =>
  answers.starter !== undefined ? STARTER.created(name) : `Created ${name}. Each week's topic is ready for its material.`;
