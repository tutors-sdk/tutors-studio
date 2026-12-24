import { findInLibrary, foundCount, foundLine, foundWhere, libraryIndex } from "../../../domain/library-search.ts";
import { createGuideCourse, type GuideCourseDeps } from "../../../application/use-cases/guide-course.ts";
import { GUIDE_NOTICE } from "../../../domain/guide.ts";
import { publishedOn } from "../../../domain/changes.ts";
import { tookFor } from "../../../domain/live-tutors.ts";
import { defaultShape, SAMPLE_COURSE, SAMPLE_NOTICE, type CourseAnswers } from "../../../domain/new-course.ts";
import { courseTemplates, TEMPLATE_LENGTHS, type TemplateId } from "../../../domain/templates.ts";
import { runTutorLimits } from "./tutor-limits.ts";
import { cellWords } from "../../../domain/outcomes.ts";
import { readableDate, termWords } from "../../../domain/term.ts";
import { engagementWords } from "../../../domain/engagement.ts";
import { createRollOver } from "../../../application/use-cases/term.ts";
import { exampleCourses, exampleItemCount } from "../../../domain/example-courses.ts";
import { createNewCourse, type NewCourseDeps } from "../../../application/use-cases/new-course.ts";
import type { ArrangePlan, AuthoringPort, QuizTarget } from "../../../application/ports/authoring.ts";
import type { PublishingPort } from "../../../application/ports/publishing.ts";
import type { HandOffPort } from "../../../application/ports/hand-off.ts";
import type { QuizForm } from "../../../domain/quiz.ts";
import type { ArrangeAction } from "../../../domain/arrange.ts";
import type { DroppedFile } from "../../../domain/material.ts";
import { createLoadedCourse, readLoadedFolder, type LoadCourseDeps } from "../../../application/use-cases/load-course.ts";
import { COURSE_LINKS, llmWhenOn, type CourseSettings } from "../../../domain/course-settings.ts";
import { studentLines, studentsFrom } from "../../../domain/enrollment.ts";
import type { FileSystemPort } from "../../../application/ports/file-system.ts";
import type { LiveTutorsPort } from "../../../application/ports/live-tutors.ts";
import { searchLibrary, type LibraryDeps } from "../../../application/use-cases/library.ts";
import { heldBack, lendable, libraryLine, type LibraryItem, libraryProgressLine, lookedLine } from "../../../domain/library.ts";
import { createComposedCourse, type ComposeDeps } from "../../../application/use-cases/compose-course.ts";
import { share, type ShareDeps } from "../../../application/use-cases/share.ts";
import { weeksNeeded, type ComposePick } from "../../../domain/compose.ts";
import { AT_THE_END, type BorrowPick } from "../../../domain/borrow.ts";
import { planBorrow } from "../../../application/use-cases/borrow.ts";
import { applyPlan } from "../../../application/use-cases/apply-plan.ts";
import { labelFor } from "../../../domain/course-map.ts";

/**
 * The headless driver: `check` prints every finding, `fix` applies every safe fix as one plan (the
 * window's "Fix all safe") and checks again, `quiz <folder>` shows the quiz as the designer opens it, and `add-quiz <topic> <form>` and
 * `save-quiz <quiz folder> <form>` save a designer's form (JSON) through an accepted plan, `history` lists what
 * this session changed and `undo [change]` puts back the latest change (or the one named). Returns the
 * exit code: 0 clean, 1 errors remain or nothing saved, 2 unknown command.
 */
export async function runHeadless(authoring: AuthoringPort, command: string, print: (line: string) => void, target = "", form?: QuizForm): Promise<number> {
  if (command === "quiz") return runQuiz(authoring, target, print);
  if (command === "add-quiz" || command === "save-quiz") return saveQuiz(authoring, command, target, form, print);
  if (command === "history") return runHistory(authoring, print);
  if (command === "undo") return runUndo(authoring, target, print);
  if (command === "arrange") return runArrange(authoring, target, print);
  if (command === "details") return runDetails(authoring, target, print);
  if (command === "outcomes") return runOutcomes(authoring, target, print);
  if (command === "tutor" || command === "tutor-limit") return runTutorLimits(authoring, command, target, print, (planned) => applyPlanned(authoring, planned, print));
  if (command === "tag") return runTag(authoring, target, print);
  if (command === "term") return runTerm(authoring, print);
  if (command === "release") return runRelease(authoring, target, print);
  if (command === "show-due") return runShowDue(authoring, target, print);
  if (command === "engagement") return runEngagement(authoring, print);
  if (command === "files") return runFiles(authoring, target, print);
  if (command === "settings") return runSettings(authoring, target, print);
  if (command === "enrollment") return runEnrollment(authoring, target, print);
  if (command === "picture-off") return applyPlanned(authoring, await authoring.planPictureRemoval(target), print);
  // `icon <folder> <iconify name> [colour]`: the icon shown on a folder's card ("" for the course), applied as accepted (STU-0493, STU-0532).
  if (command === "icon") {
    const words = target.trim().split(/\s+/);
    const coloured = words.length > 1 && !words[words.length - 1].includes(":") && words[words.length - 2].includes(":");
    const colour = coloured ? words.pop()! : "";
    const icon = words.pop() ?? "";
    return applyPlanned(authoring, await authoring.planIcon(words.join(" "), icon, colour), print);
  }
  // `video <folder> <address> [start] [stop]`: a video, or part of one, on a card (STU-0523, STU-0524); `video-off <folder>` takes it off (STU-0525).
  if (command === "video") {
    const [folder = "", address = "", start = "", end = ""] = target.split(/\s+/);
    return applyPlanned(authoring, await authoring.planVideo(folder, address, start, end), print);
  }
  if (command === "video-off") return applyPlanned(authoring, await authoring.planVideoRemoval(target), print);
  // Emptying the bin deletes for good: the plan's warning is printed before it applies (ADR 0074).
  if (command === "empty-bin") return applyPlanned(authoring, await authoring.planEmptyBin(), print);
  // Labs in lab-… folders renamed to Tutors' book-… (STU-0457).
  if (command === "lab-names") return applyPlanned(authoring, await authoring.planLabNames(), print);
  if (command !== "check" && command !== "fix") {
    print(
      `Unknown command "${command}". Use check, fix, quiz, add-quiz, save-quiz, history, undo, arrange, details, settings, enrollment, outcomes, tag, tutor, tutor-limit, term, release, show-due, roll-over, engagement, files, picture, picture-off, icon, video, video-off or lab-names.`,
    );
    return 2;
  }
  if (command === "fix") {
    const plan = await authoring.planFixAll();
    if (plan !== null) {
      const result = await authoring.apply(plan);
      print(result.ok ? `Fixed: ${plan.summary}` : `Couldn't ${plan.summary.toLowerCase()}: ${result.blockedBy} (${result.reason})`);
    }
  }
  const view = await authoring.refresh();
  for (const finding of view.findings) print(`${finding.severity.padEnd(5)} ${finding.path === "" ? "(course folder)" : finding.path}: ${finding.message}`);
  const errors = view.findings.filter((f) => f.severity === "error").length;
  print(errors === 0 ? "Everything checks out." : `${errors} problem${errors === 1 ? "" : "s"} to fix before publishing.`);
  return errors === 0 ? 0 : 1;
}

/** `history`: each change this session applied, newest first. */
function runHistory(authoring: AuthoringPort, print: (line: string) => void): number {
  const entries = authoring.history();
  if (entries.length === 0) print("Studio hasn't changed this course yet.");
  for (const entry of entries) print(`${entry.at} ${entry.undone ? "(put back) " : ""}${entry.summary}`);
  return 0;
}

/** `undo [change]`: the plan that puts back the latest change still in place, or the one named, applied as accepted. */
async function runUndo(authoring: AuthoringPort, id: string, print: (line: string) => void): Promise<number> {
  const latest = authoring.history().find((entry) => !entry.undone);
  const chosen = id === "" ? latest?.id : id;
  if (chosen === undefined) {
    print("There is nothing to put back.");
    return 1;
  }
  const planned = await authoring.planUndo(chosen);
  if (!planned.ok) {
    print(planned.message);
    return 1;
  }
  const result = await authoring.apply(planned.plan);
  print(result.ok ? `Done: ${planned.plan.summary}.` : `Nothing changed: ${result.blockedBy} couldn't be changed (${result.reason}).`);
  return result.ok ? 0 : 1;
}

/** Prints a plan, applies it as accepted, and says how it went: 0 when it applied, 1 when it was refused. */
export async function applyPlanned(authoring: AuthoringPort, planned: ArrangePlan, print: (line: string) => void): Promise<number> {
  if (!planned.ok) {
    print(planned.message);
    return 1;
  }
  print(`Plan: ${planned.plan.summary}.`);
  for (const note of planned.notes) print(note);
  const result = await authoring.apply(planned.plan);
  print(result.ok ? `Done: ${planned.plan.summary}.` : `Nothing changed: ${result.blockedBy} couldn't be changed (${result.reason}).`);
  return result.ok ? 0 : 1;
}

/**
 * `outcomes`: the course's outcomes and the coverage map, week by week, with its flags. `outcomes
 * "Understand: Students can ...|Apply: Students can ..."` writes them, keeping the id of each one already
 * there in the same place, and `outcomes none` takes them all out (STU-0187 to STU-0192).
 */
async function runOutcomes(authoring: AuthoringPort, words: string, print: (line: string) => void): Promise<number> {
  if (words.trim() !== "") {
    const before = await authoring.outcomes();
    const drafts =
      words.trim() === "none"
        ? []
        : words.split("|").map((pair, index) => {
            const at = pair.indexOf(":");
            return { id: before[index]?.id, level: pair.slice(0, at).trim(), text: pair.slice(at + 1).trim() };
          });
    return applyPlanned(authoring, await authoring.planOutcomes(drafts), print);
  }
  const map = await authoring.coverage();
  if (map === null) {
    print("This course has no learning outcomes yet.");
    return 0;
  }
  for (const row of map.rows) {
    print(`${row.outcome.id} (${row.outcome.level}) ${row.outcome.text}${row.flags.length > 0 ? `: ${row.flags.join("; ")}` : ""}`);
    row.cells.forEach((cell, index) => {
      if (cell.length > 0) print(`  ${map.weeks[index].title}: ${cellWords(cell)}`);
    });
  }
  for (const week of map.weeks) if (week.flag !== null) print(`${week.title}: ${week.flag}`);
  for (const unknown of map.unknown) print(`${unknown.id} is named by ${unknown.items.join(", ")} but is not one of the course's outcomes.`);
  return 0;
}

/** `tag <item> LO1,LO3`: the item serves these outcomes; `tag <item> none` takes them off (STU-0188). */
async function runTag(authoring: AuthoringPort, words: string, print: (line: string) => void): Promise<number> {
  const [item = "", ids = ""] = words.trim().split(/\s+/);
  const wanted =
    ids === "none"
      ? []
      : ids
          .split(",")
          .map((id) => id.trim())
          .filter((id) => id !== "");
  return applyPlanned(authoring, await authoring.planTag(item, wanted), print);
}

/** `term`: today's teaching week, what is hidden and when it is due out, and what is due now (STU-0196, STU-0198). */
async function runTerm(authoring: AuthoringPort, print: (line: string) => void): Promise<number> {
  const term = await authoring.term();
  if (term === null) {
    print('This course has no calendar. Give it a start date with details "start=YYYY-MM-DD" first.');
    return 0;
  }
  print(termWords(term));
  for (const place of term.hidden) print(`Hidden: ${place.title}${place.release === null ? "" : `, due out ${readableDate(place.release)}`}`);
  for (const place of term.due) print(`Due: ${place.title}. Run show-due ${place.path}, then publish.`);
  return 0;
}

/** `engagement`: each week's figures, counts only; with no engagement adapter bound, says there are none (STU-0200, STU-0201). */
async function runEngagement(authoring: AuthoringPort, print: (line: string) => void): Promise<number> {
  const figures = await authoring.engagement();
  if (figures === null) {
    print("No engagement figures: Studio isn't reading Tutors' time data for this course.");
    return 0;
  }
  for (const week of Object.values(figures)) print(`${week.path}: ${engagementWords(week)}`);
  return 0;
}

/** `release <folder> YYYY-MM-DD`: hidden from students until that day; `release <folder> none` takes the date away (STU-0197). */
async function runRelease(authoring: AuthoringPort, words: string, print: (line: string) => void): Promise<number> {
  const [folder = "", date = ""] = words.trim().split(/\s+/);
  return applyPlanned(authoring, await authoring.planRelease(folder, date === "none" ? null : date), print);
}

/** `show-due <folder>`: shows a week whose release date has come; publish after it (STU-0198). */
async function runShowDue(authoring: AuthoringPort, folder: string, print: (line: string) => void): Promise<number> {
  return applyPlanned(authoring, await authoring.planShowDue(folder.trim()), print);
}

/**
 * `details "title=...|credits=...|start=YYYY-MM-DD"`: the course's details, any left out kept as they are.
 * With nothing given, prints them.
 */
async function runDetails(authoring: AuthoringPort, words: string, print: (line: string) => void): Promise<number> {
  const now = await authoring.courseDetails();
  if (words.trim() === "") {
    print(`Title: ${now.title}`);
    print(`Credits: ${now.credits === "" ? "none" : now.credits}`);
    print(`Starts: ${now.start ?? "no calendar"}`);
    return 0;
  }
  const given = new Map(
    words.split("|").map((pair) => {
      const at = pair.indexOf("=");
      return [pair.slice(0, at).trim(), pair.slice(at + 1)] as const;
    }),
  );
  return applyPlanned(
    authoring,
    await authoring.planDetails({ title: given.get("title") ?? now.title, credits: given.get("credits") ?? now.credits, start: given.get("start") ?? now.start }),
    print,
  );
}

/**
 * `settings "moodle=https://...|slack=|lightboxpdf=on|llm=off|parent=..."`: the course's links and settings,
 * any left out kept as they are, an empty link taken off (STU-0535 to STU-0538). With nothing given, prints them.
 */
async function runSettings(authoring: AuthoringPort, words: string, print: (line: string) => void): Promise<number> {
  const now = await authoring.courseSettings();
  if (words.trim() === "") {
    for (const link of COURSE_LINKS) print(`${link.word}: ${now.links[link.key] === "" ? "none" : now.links[link.key]}`);
    print(`Slides open over the page: ${now.lightboxPdf ? "yes" : "no"}`);
    print(`Published as text for AI tools: ${now.llm > 0 ? "yes" : "no"}`);
    print(`Belongs to: ${now.parent === "" ? "no other course" : now.parent}`);
    return 0;
  }
  const given = new Map(
    words.split("|").map((pair) => {
      const at = pair.indexOf("=");
      return [pair.slice(0, at).trim(), pair.slice(at + 1).trim()] as const;
    }),
  );
  const on = (key: string, was: boolean) => (given.has(key) ? given.get(key) === "on" : was);
  const links = Object.fromEntries(COURSE_LINKS.map((link) => [link.key, given.get(link.key) ?? now.links[link.key]])) as CourseSettings["links"];
  const llm = on("llm", now.llm > 0) ? llmWhenOn(now.llm) : 0;
  return applyPlanned(authoring, await authoring.planSettings({ links, lightboxPdf: on("lightboxpdf", now.lightboxPdf), llm, parent: given.get("parent") ?? now.parent }), print);
}

/**
 * `enrollment "signin=on|private=on|educators=a,b|students=octocat, Mona Lisa;hubot"`: who may see the course, anything
 * left out kept as it is (STU-0540 to STU-0543). With nothing given, prints it.
 */
async function runEnrollment(authoring: AuthoringPort, words: string, print: (line: string) => void): Promise<number> {
  const now = await authoring.courseEnrollment();
  if (words.trim() === "") {
    print(`Students sign in with GitHub: ${now.signIn ? "yes" : "no"}`);
    print(`Kept out of the Tutors catalogue: ${now.hidden ? "yes" : "no"}`);
    print(`Educators: ${now.educators.length === 0 ? "none" : now.educators.join(", ")}`);
    print(`Students: ${now.students.length === 0 ? "anyone who signs in" : studentLines(now.students).split("\n").join("; ")}`);
    return 0;
  }
  const given = new Map(
    words.split("|").map((pair) => {
      const at = pair.indexOf("=");
      return [pair.slice(0, at).trim(), pair.slice(at + 1).trim()] as const;
    }),
  );
  const on = (key: string, was: boolean) => (given.has(key) ? given.get(key) === "on" : was);
  const educators = given.has("educators") ? given.get("educators")!.split(",") : now.educators;
  const students = given.has("students") ? studentsFrom(given.get("students")!.split(";").join("\n")) : now.students;
  return applyPlanned(authoring, await authoring.planEnrollment({ signIn: on("signin", now.signIn), hidden: on("private", now.hidden), educators, students }), print);
}

/** `files <folder>`: the pages and the other files directly in a folder, each of which Remove can take to the bin (STU-0368). */
async function runFiles(authoring: AuthoringPort, folder: string, print: (line: string) => void): Promise<number> {
  const pages = await authoring.pages(folder);
  const files = await authoring.files(folder);
  for (const page of pages) print(`Page: ${page.path}`);
  for (const file of files) print(`File: ${file}`);
  if (pages.length + files.length === 0) print("Nothing here but folders.");
  return 0;
}

/** `picture <folder> <file>`: makes a file the card picture for a folder ("" for the course), applied as accepted. */
export async function runPicture(authoring: AuthoringPort, folder: string, file: DroppedFile, print: (line: string) => void): Promise<number> {
  return applyPlanned(authoring, await authoring.planPicture(folder, file), print);
}

/**
 * `arrange "<action> ..."`: reorder <folder> <item> <item>..., move <item> <into>, retitle <item> <title...>,
 * hide <week>, show <week>, remove <item>, restore <name> <into>. Prints the plan and its notes, then applies
 * it as accepted. Exit 0 when it applied, 1 when it was refused, 2 for words it doesn't know.
 */
async function runArrange(authoring: AuthoringPort, words: string, print: (line: string) => void): Promise<number> {
  const action = arrangeAction(words);
  if (action === null) {
    print(`Unknown arrangement "${words}". Use reorder, move, retitle, hide, show, remove or restore.`);
    return 2;
  }
  return applyPlanned(authoring, await authoring.planArrange(action), print);
}

function arrangeAction(words: string): ArrangeAction | null {
  const [verb, ...rest] = words.split(" ").map((word) => (word === '""' ? "" : word));
  if (verb === "reorder" && rest.length >= 2) return { action: "reorder", folder: rest[0], order: rest.slice(1) };
  if (verb === "move" && rest.length === 2) return { action: "move", item: rest[0], into: rest[1] };
  if (verb === "retitle" && rest.length >= 2) return { action: "retitle", item: rest[0], title: rest.slice(1).join(" ") };
  if ((verb === "hide" || verb === "show") && rest.length === 1) return { action: "hide", item: rest[0], hidden: verb === "hide" };
  if (verb === "remove" && rest.length === 1) return { action: "remove", item: rest[0] };
  if (verb === "restore" && rest.length === 2) return { action: "restore", name: rest[0], into: rest[1] };
  return null;
}

/** `quiz <folder>`: the quiz as the designer opens it, in the lecturer's words. Exit 0, or 1 when the folder has no quiz page. */
async function runQuiz(authoring: AuthoringPort, folder: string, print: (line: string) => void): Promise<number> {
  const opened = await authoring.openQuiz(folder);
  if (opened.page === null) {
    print(`There is no quiz page in ${folder}.`);
    return 1;
  }
  const { form } = opened;
  print(`Quiz: ${form.heading}`);
  print(form.timeLimit === null ? "Untimed" : `${form.timeLimit} seconds per question`);
  form.questions.forEach((question, index) => {
    print(`${index + 1}. ${question.text}`);
    question.answers.forEach((answer, at) => print(`   ${at === question.right ? "[right]" : "[     ]"} ${answer}`));
  });
  for (const sentence of opened.leftOut) print(`Left out: ${sentence}`);
  return 0;
}

/** `add-quiz` and `save-quiz`: plan the form's quiz, then apply the plan as an accepted one. */
async function saveQuiz(authoring: AuthoringPort, command: string, folder: string, form: QuizForm | undefined, print: (line: string) => void): Promise<number> {
  if (form === undefined) {
    print(`${command} needs the quiz as a JSON file.`);
    return 1;
  }
  let target: QuizTarget = { newIn: folder };
  if (command === "save-quiz") {
    const page = (await authoring.openQuiz(folder)).page;
    if (page === null) {
      print(`There is no quiz page in ${folder}.`);
      return 1;
    }
    target = { page };
  }
  const planned = await authoring.planQuiz(target, form);
  if (!planned.ok) {
    print(planned.message);
    return 1;
  }
  const result = await authoring.apply(planned.plan);
  print(result.ok ? `Done: ${planned.plan.summary}.` : `Nothing changed: ${result.blockedBy} (${result.reason}).`);
  return result.ok ? 0 : 1;
}

export const newUsage =
  "Usage: headless new <parent folder> --name <course> [--weeks N] [--lectures N] [--labs N] [--readings N] [--project] [--template <id>] [--example <id>] [--lecturer <name>], or headless new <parent folder> --sample, or headless new <parent folder> --guide";

/** Reads `new <parent> --name ...` into the answers. Returns a message when the arguments are wrong. */
export function parseNewArgs(args: readonly string[]): { parent: string; answers: CourseAnswers } | string {
  const values: Record<string, string> = {};
  const loose: string[] = [];
  let project = false;
  let sample = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--project" || args[i] === "--sample") {
      if (args[i] === "--sample") sample = true;
      else project = true;
      continue;
    }
    if (!args[i].startsWith("--")) {
      loose.push(args[i]);
      continue;
    }
    const value = args[i + 1];
    if (value === undefined) return `${args[i]} needs a value. ${newUsage}`;
    values[args[i].slice(2)] = value;
    i++;
  }
  const unknown = Object.keys(values).find((key) => !["name", "lecturer", "weeks", "lectures", "labs", "readings", "template", "example"].includes(key));
  if (unknown !== undefined) return `Unknown option --${unknown}. ${newUsage}`;
  if (loose.length !== 1) return `Name one parent folder. ${newUsage}`;
  // `--sample`: the course a first run offers to try Studio on (STU-0211).
  if (sample) return Object.keys(values).length > 0 ? `--sample takes no other options. ${newUsage}` : { parent: loose[0], answers: SAMPLE_COURSE };
  // With none of --lectures, --labs or --readings the week is the default; with any, the rest default to none.
  const shaped = values.lectures !== undefined || values.labs !== undefined || values.readings !== undefined;
  return {
    parent: loose[0],
    answers: {
      name: values.name ?? "",
      lecturer: values.lecturer ?? "",
      weeks: Number(values.weeks ?? "12"),
      shape: shaped ? { lectures: Number(values.lectures ?? "0"), labs: Number(values.labs ?? "0"), readings: Number(values.readings ?? "0") } : defaultShape,
      project,
      ...(values.template === undefined ? {} : { template: values.template as TemplateId }),
      ...(values.example === undefined ? {} : { example: values.example }),
    },
  };
}

/** `headless templates`: the template with what its weeks hold and its lengths, then each reference course to start from (STU-0162). */
/**
 * `headless library <folder> [<folder> ...]`: every Tutors course in those folders and below them, each
 * checked, ready ones first (STU-0261 to STU-0265). `--items` lists what each ready course can lend. Reads only.
 * Returns 0 when it searched, 1 when no folder was given or none could be read.
 */
export async function runLibrary(deps: LibraryDeps, args: readonly string[], print: (line: string) => void): Promise<number> {
  const showItems = args.includes("--items");
  const at = args.indexOf("--find");
  const typed = at < 0 ? null : args[at + 1];
  const folders = args.filter((arg, i) => arg !== "--items" && (at < 0 || (i !== at && i !== at + 1)));
  if (folders.length === 0 || typed === undefined) {
    print('Usage: headless library <folder> [<folder> ...] [--items] [--find "<words>"]');
    return 1;
  }
  // How far each folder's look got, said once it is done looking, and each course as it is checked (STU-0301).
  const looking = new Map<string, { looked: number; found: number }>();
  const said = new Set<string>();
  const sayLooked = (folder: string) => {
    const last = looking.get(folder);
    if (last === undefined || said.has(folder)) return;
    said.add(folder);
    print(lookedLine(folder, last.looked, last.found));
  };
  const library = await searchLibrary(deps, folders, {
    progress: (progress) => {
      if (progress.stage === "looking") return void looking.set(progress.library, { looked: progress.looked, found: progress.found });
      sayLooked(progress.library);
      print(libraryProgressLine(progress));
    },
  });
  for (const folder of folders) sayLooked(folder);
  for (const unread of library.unread) print(`Couldn't search ${unread.library}: ${unread.message}`);
  if (typed !== null) {
    // Searching by name, as a week does (STU-0446): each match with the pick that borrows it.
    const found = findInLibrary(libraryIndex(library), typed);
    for (const entry of found) print(`${foundLine(entry)}, from ${foundWhere(entry)} (${entry.course.path}:${entry.item.path})`);
    print(foundCount(found.length, typed));
    return found.length === 0 ? 1 : 0;
  }
  for (const course of library.courses) {
    print(libraryLine(course));
    // Each with how many problems are in it, when it has any (STU-0451).
    const problems = (n = 0) => (n === 0 ? "" : `, ${n} problem${n === 1 ? "" : "s"} to fix`);
    // A link to another course is that course's card (STU-0453).
    const linked = (item: LibraryItem) =>
      item.linksTo !== undefined ? `, links to the course ${item.linksTo}` : item.links ? `, holds ${item.links} link${item.links === 1 ? "" : "s"} to other courses` : "";
    if (showItems) for (const item of course.items) print(`  ${labelFor(item.kind)}: ${item.title} (${item.path})${problems(item.problems)}${linked(item)}`);
  }
  const ready = library.courses.filter((course) => course.group === "ready").length;
  const count = library.courses.length;
  print(count === 0 ? "No Tutors courses found." : `Found ${count} course${count === 1 ? "" : "s"}: ${ready} ready, ${count - ready} to fix.`);
  return library.unread.length === folders.length ? 1 : 0;
}

const composeUsage = 'Usage: headless compose <parent> --name "<course>" [--lecturer "<name>"] [--weeks N] --from <library folder> --pick "<course>:<item>@<week>" [--pick ...]';

/**
 * `headless compose`: a new course made from weeks and items in a library folder (STU-0266 to STU-0270). Each
 * `--pick` names a ready course by its folder in the library ("" for the library folder itself), an item by its
 * path in that course, and the week it goes in (0 for the module's own unit). Prints the plan and its notes, then
 * makes the course as accepted. Returns 0 when it was made, 1 otherwise.
 */
export async function runCompose(
  deps: LibraryDeps & Omit<ComposeDeps, "library" | "rules"> & { makeFolder: (parent: string) => (name: string) => Promise<FileSystemPort> },
  args: readonly string[],
  print: (line: string) => void,
): Promise<number> {
  const values: Record<string, string> = {};
  const picks: string[] = [];
  const loose: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("--")) {
      loose.push(args[i]);
      continue;
    }
    const value = args[i + 1];
    if (value === undefined || !["name", "lecturer", "weeks", "from", "pick"].includes(args[i].slice(2))) {
      print(composeUsage);
      return 1;
    }
    if (args[i] === "--pick") picks.push(value);
    else values[args[i].slice(2)] = value;
    i++;
  }
  if (loose.length !== 1 || values.from === undefined) {
    print(composeUsage);
    return 1;
  }
  const library = await searchLibrary(deps, [values.from]);
  for (const unread of library.unread) print(`Couldn't search ${unread.library}: ${unread.message}`);
  const chosen: ComposePick[] = [];
  for (const words of picks) {
    const match = /^(.*):(.+)@(\d+)$/.exec(words);
    const course = match ? library.courses.find((found) => found.path === match[1]) : undefined;
    if (!match || course === undefined) {
      print(match ? `There is no course at "${match[1]}" in ${values.from}.` : `Pick as "<course>:<item>@<week>", not "${words}".`);
      return 1;
    }
    const item = course.items.find((found) => found.path === match[2]);
    if (item === undefined) {
      print(`${course.title} has no item at "${match[2]}".`);
      return 1;
    }
    // What has a problem in it is held back until it is fixed (STU-0452).
    if (!lendable(item)) {
      print(heldBack(item, course.title));
      return 1;
    }
    chosen.push({ course, item, week: Number(match[3]) });
  }
  const answers = { name: values.name ?? "", lecturer: values.lecturer ?? "", weeks: Number(values.weeks ?? weeksNeeded(chosen)) };
  const made = await createComposedCourse({ ...deps, makeFolder: deps.makeFolder(loose[0]) }, answers, chosen);
  if (!made.ok) {
    for (const line of made.problems.length > 0 ? made.problems.map((p) => `${p.field}: ${p.message}`) : [made.reason]) print(line);
    return 1;
  }
  print(`Plan: ${made.compose.plan.summary}.`);
  for (const note of made.compose.notes) print(note);
  print(`Created ${made.folder}.`);
  return 0;
}

const borrowUsage = 'Usage: headless borrow <course folder> --from <library folder> --pick "<course>:<item>@<folder in the course, or end>" [--pick ...]';

/**
 * `headless borrow`: weeks, units and items from ready courses in a library folder copied into a course the
 * lecturer already has (STU-0332 to STU-0334). Each pick names where it goes: a folder of the course, or "end"
 * for a new week or unit at its end. Prints the plan and its notes, then applies it as accepted. Returns 0 when
 * it was copied.
 */
export async function runBorrow(
  deps: LibraryDeps & Omit<ComposeDeps, "library" | "rules"> & { course: (folder: string) => FileSystemPort },
  args: readonly string[],
  print: (line: string) => void,
): Promise<number> {
  const picks: string[] = [];
  const loose: string[] = [];
  let from: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("--")) {
      loose.push(args[i]);
      continue;
    }
    const value = args[i + 1];
    if (value === undefined || !["--from", "--pick"].includes(args[i])) {
      print(borrowUsage);
      return 1;
    }
    if (args[i] === "--pick") picks.push(value);
    else from = value;
    i++;
  }
  if (loose.length !== 1 || from === undefined || picks.length === 0) {
    print(borrowUsage);
    return 1;
  }
  const library = await searchLibrary(deps, [from]);
  for (const unread of library.unread) print(`Couldn't search ${unread.library}: ${unread.message}`);
  const chosen: BorrowPick[] = [];
  for (const words of picks) {
    const match = /^(.*):(.+)@(.+)$/.exec(words);
    const course = match ? library.courses.find((found) => found.path === match[1]) : undefined;
    if (!match || course === undefined) {
      print(match ? `There is no course at "${match[1]}" in ${from}.` : `Pick as "<course>:<item>@<folder>", not "${words}".`);
      return 1;
    }
    const item = course.items.find((found) => found.path === match[2]);
    if (item === undefined) {
      print(`${course.title} has no item at "${match[2]}".`);
      return 1;
    }
    chosen.push({ course, item, into: match[3] === "end" ? AT_THE_END : match[3] });
  }
  const target = deps.course(loose[0]);
  const planned = await planBorrow(deps, target, chosen);
  if (!planned.ok) {
    for (const problem of planned.problems) print(problem);
    return 1;
  }
  print(`Plan: ${planned.plan.summary}.`);
  for (const note of planned.notes) print(note);
  const applied = await applyPlan(target, planned.plan);
  if (!applied.ok) {
    print(`Nothing was copied: ${applied.blockedBy} (${applied.reason})`);
    return 1;
  }
  print(`Copied into ${loose[0]}.`);
  return 0;
}

const shareUsage = 'Usage: headless share <library folder> --course <course> [--item <item>] --to <registry folder> --publisher "<name>" --licence <SPDX id> [--name <entry>]';

/**
 * `headless share`: a ready course in a library folder, or one item of it, shared into a folder registry under a
 * licence (STU-0271 to STU-0274, STU-0277). `--course` names the course by its folder in the library ("" for the
 * library folder itself). Prints the plan and its notes, then shares as accepted. Returns 0 when it was shared.
 */
export async function runShare(deps: LibraryDeps & ShareDeps, args: readonly string[], print: (line: string) => void): Promise<number> {
  const values: Record<string, string> = {};
  const loose: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("--")) {
      loose.push(args[i]);
      continue;
    }
    const value = args[i + 1];
    if (value === undefined || !["course", "item", "to", "publisher", "licence", "name"].includes(args[i].slice(2))) {
      print(shareUsage);
      return 1;
    }
    values[args[i].slice(2)] = value;
    i++;
  }
  if (loose.length !== 1 || values.course === undefined || values.to === undefined) {
    print(shareUsage);
    return 1;
  }
  const library = await searchLibrary(deps, [loose[0]]);
  const course = library.courses.find((found) => found.path === values.course);
  if (course === undefined) {
    print(`There is no course at "${values.course}" in ${loose[0]}.`);
    return 1;
  }
  const shared = await share(deps, { course, item: values.item ?? null, registry: values.to, publisher: values.publisher ?? "", name: values.name, licence: values.licence ?? "" });
  if (!shared.ok) {
    for (const line of shared.problems.length > 0 ? shared.problems.map((p) => `${p.field}: ${p.message}`) : [shared.reason]) print(line);
    return 1;
  }
  print(`Plan: ${shared.share.plan.summary}.`);
  for (const note of shared.share.notes) print(note);
  print(`Shared as ${shared.share.publisher}/${shared.share.name} version ${shared.share.version}.`);
  return 0;
}

export function runTemplates(print: (line: string) => void): number {
  for (const template of courseTemplates) print(`--template ${template.id}: ${template.name}. ${template.week} ${TEMPLATE_LENGTHS.join(", ")} weeks.`);
  for (const example of exampleCourses)
    print(`--example ${example.id}: ${example.name}, shaped on ${example.modelledOn}. ${example.weeks.length} weeks, ${exampleItemCount(example)} items.`);
  return 0;
}

/**
 * `headless new`: the new-course questions without a window. Prints what it made, or each answer to
 * change. Returns 0 when the course was created, 1 otherwise.
 */
export async function runHeadlessNew(deps: (parent: string) => NewCourseDeps, args: readonly string[], print: (line: string) => void): Promise<number> {
  const parsed = parseNewArgs(args);
  if (typeof parsed === "string") {
    print(parsed);
    return 1;
  }
  const result = await createNewCourse(deps(parsed.parent), parsed.answers);
  if (!result.ok) {
    for (const line of result.problems.length > 0 ? result.problems.map((p) => `${p.field}: ${p.message}`) : [result.reason]) print(line);
    return 1;
  }
  print(`Created ${result.folder}.`);
  if (parsed.answers === SAMPLE_COURSE) print(SAMPLE_NOTICE);
  return 0;
}

/** `new <parent folder> --guide`: the Studio guide, made in a folder of its own inside the parent (STU-0360, ADR 0072). */
export async function runHeadlessGuide(deps: (parent: string) => GuideCourseDeps, args: readonly string[], print: (line: string) => void): Promise<number> {
  const loose = args.filter((arg) => arg !== "--guide");
  if (loose.length !== 1 || loose[0].startsWith("--")) {
    print(`--guide takes one parent folder and no other options. ${newUsage}`);
    return 1;
  }
  const result = await createGuideCourse(deps(loose[0]));
  if (!result.ok) {
    print(result.reason);
    return 1;
  }
  print(`Created ${result.folder}.`);
  print(GUIDE_NOTICE);
  return 0;
}

/**
 * `save`, `save-website <parent folder>` and `publish <site>`: the publishing journeys without a
 * window. Prints each step, then the link or folder, or the reason and the tool's last lines. Returns 0
 * on success, 1 otherwise.
 */
export async function runPublishing(publishing: PublishingPort, command: string, print: (line: string) => void, site = "", courseName = ""): Promise<number> {
  const step = (line: string) => print(`… ${line}`);

  if (command === "save") {
    const result = await publishing.save(step);
    if (!result.ok) return failed(result, print);
    if (result.added.length > 0) print(`Added the standard setup: ${result.added.join(", ")}.`);
    print("The course passes the Tutors rules and has the setup Tutors expects. It is saved in its own folder, ready to publish to Netlify whenever you like.");
    if (result.warnings > 0) print(`${result.warnings} suggestion${result.warnings === 1 ? "" : "s"} to look at when you have time; none stops it.`);
    return 0;
  }
  if (command === "save-website") {
    if (site === "") {
      print("Name the folder to save the website in: save-website <parent folder>.");
      return 2;
    }
    const result = await publishing.saveWebsite(site, courseName, step);
    if (!result.ok) return failed(result, print);
    print(`Saved the course as a website in ${result.folder}. Open ${result.page} in any browser.`);
    return 0;
  }
  if (command === "publish") {
    const host = await publishing.host();
    if (!host.signedIn) {
      print(`Sign in to ${host.name} first: set NETLIFY_AUTH_TOKEN to a personal access token.`);
      return 1;
    }
    const result = await publishing.publish(site, step);
    if (!result.ok) return failed(result, print);
    print(`Published to ${host.name}: ${result.siteUrl} (${result.uploaded} file${result.uploaded === 1 ? "" : "s"} sent).`);
    print(`Students read it at ${result.readerUrl}`);
    return 0;
  }
  if (command === "changes") {
    const changes = await publishing.changes();
    if (changes === null) {
      print("This course hasn't been published from Studio yet.");
      return 0;
    }
    print(`Since you last published, on ${publishedOn(changes.at)}:`);
    for (const line of changes.lines) print(line);
    const weeks = await publishing.weeksChanged();
    if (weeks.length > 0) print(`Weeks marked "Changed since you published": ${weeks.join(", ")}.`);
    return 0;
  }
  print(`Unknown command "${command}". Use save, save-website <parent folder>, publish <site> or changes.`);
  return 2;
}

function failed(result: { reason: string; detail: string }, print: (line: string) => void): number {
  print(result.reason);
  for (const line of result.detail === "" ? [] : result.detail.split("\n")) print(`  ${line}`);
  return 1;
}

/**
 * Step 9's hand-off from a terminal: `ignore-build` applies the plan that leaves json/ out of git, and
 * `push "<message>"` commits and pushes with the computer's git. Returns 0 on success, 1 otherwise.
 */
export async function runHandOff(handOff: HandOffPort, authoring: AuthoringPort, command: string, print: (line: string) => void, message = ""): Promise<number> {
  if (command === "ignore-build") {
    const plan = await handOff.planIgnoreBuild();
    const result = await authoring.apply(plan);
    print(result.ok ? `Done: ${plan.summary}` : `Couldn't ${plan.summary.toLowerCase()}: ${result.blockedBy} (${result.reason})`);
    return result.ok ? 0 : 1;
  }
  if (command === "push") {
    const outcome = await handOff.commitAndPush(message);
    if (!outcome.ok) {
      failed(outcome, print);
      if (!(await handOff.status()).ignoresBuild) print("The ignore-build command adds them.");
      return 1;
    }
    print(outcome.summary);
    return 0;
  }
  print(`Unknown command "${command}". Use push "<message>" or ignore-build.`);
  return 2;
}

export const loadUsage = "Usage: headless load <folder> <parent folder> --name <course> [--lecturer <name>] [--start YYYY-MM-DD]";

/**
 * `headless load`: points Studio at a folder. A Tutors course is left as it is, to open; a folder of the
 * lecturer's own material becomes a new course in the parent folder, and the folder itself is only read.
 */
export async function runHeadlessLoad(source: FileSystemPort, deps: (parent: string) => LoadCourseDeps, args: readonly string[], print: (line: string) => void): Promise<number> {
  const values: Record<string, string> = {};
  const loose: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("--")) {
      loose.push(args[i]);
      continue;
    }
    if (args[i + 1] === undefined || !["name", "lecturer", "start"].includes(args[i].slice(2))) {
      print(loadUsage);
      return 2;
    }
    values[args[i].slice(2)] = args[++i];
  }
  const loaded = await readLoadedFolder(source);
  if (loaded.kind === "course") {
    print(loaded.at === "" ? "This folder is already a Tutors course: open it as it is." : `This folder holds a Tutors course in ${loaded.at}: open it as it is.`);
    return 0;
  }
  if (loose.length !== 1) {
    print(loadUsage);
    return 2;
  }
  const result = await createLoadedCourse(deps(loose[0]), { name: values.name ?? "", lecturer: values.lecturer ?? "", start: values.start ?? null }, loaded.files);
  if (!result.ok) {
    for (const line of result.problems.length > 0 ? result.problems.map((p) => `${p.field}: ${p.message}`) : [result.reason]) print(line);
    return 1;
  }
  print(`Created ${result.folder}: ${result.load.plan.summary.slice(result.load.plan.summary.indexOf(": ") + 2)}.`);
  for (const file of result.load.tray) print(`Left in your folder: ${file.path}. ${file.message}`);
  return 0;
}

/**
 * `headless <course> live [tutors folder]`: the course live in Tutors on this computer. With no folder, in the
 * Tutors reader inside Studio (ADR 0045); with one, in the lecturer's own copy (ADR 0042), run there or used if
 * already running. Builds the course, serves it, prints the link, then rebuilds after every change `watch`
 * hears until `until` resolves (Ctrl+C), and stops.
 */
export async function runLive(
  live: LiveTutorsPort,
  tutorsFolder: string,
  print: (line: string) => void,
  watch: (onChange: () => void) => () => void,
  until: Promise<void>,
): Promise<number> {
  if (tutorsFolder === "" && !live.inside) {
    print("Name your copy of Tutors: live <folder you cloned tutors-sdk/tutors-mono-repo into>.");
    return 2;
  }
  if (tutorsFolder !== "") {
    const chosen = await live.choose(tutorsFolder);
    if (!chosen.ok) return failed(chosen, print);
  }
  const started = await live.start((step) => print(`… ${step}`));
  if (!started.ok) return failed(started, print);
  print(`Live in Tutors: ${started.link}`);
  print("Every change to the course rebuilds it. Press Ctrl+C to stop.");
  const unwatch = watch(() => {
    void live.changed().then((update) => {
      if (update.ok) print(`Tutors is up to date: rebuilt ${tookFor(update.ms)}.`);
      else {
        print(update.reason);
        if (update.detail !== "") print(update.detail);
      }
    });
  });
  await until;
  unwatch();
  await live.stop();
  print("Stopped: Tutors on this computer no longer shows the course.");
  return 0;
}

export const rollOverUsage = "Usage: headless <course folder> roll-over <parent folder> --name <next year's course> [--start YYYY-MM-DD]";

/**
 * `roll-over <parent> --name <course> [--start YYYY-MM-DD]`: next year's course from this one, in a new
 * folder in the parent, with the same content and outcomes, no release dates, and a calendar from the
 * Monday of the start (STU-0199). This course is never changed.
 */
export async function runRollOver(deps: (parent: string) => NewCourseDeps, source: FileSystemPort, args: readonly string[], print: (line: string) => void): Promise<number> {
  const [parent, ...rest] = args;
  const value = (flag: string) => {
    const at = rest.indexOf(flag);
    return at === -1 ? undefined : rest[at + 1];
  };
  if (parent === undefined || parent.startsWith("--") || value("--name") === undefined) {
    print(rollOverUsage);
    return 1;
  }
  const made = await createRollOver(deps(parent), source, { name: value("--name")!, start: value("--start") ?? null });
  if (!made.ok) {
    print(made.reason);
    return 1;
  }
  print(`Made ${made.folder} from this course.`);
  return 0;
}
