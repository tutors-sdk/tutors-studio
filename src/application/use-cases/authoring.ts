import { buildCourseMap } from "../../domain/course-map.ts";
import { errorsFirst, withoutKindGuesses, type Finding } from "../../domain/finding.ts";
import type { Plan } from "../../domain/plan.ts";
import { arrangedSelection, arrangeSummary, type ArrangeAction } from "../../domain/arrange.ts";
import { BIN_FOLDER, binName, binWords, emptyBinOps, sameBytes, undoProblems, undoSummary, type BinEntry, type Change } from "../../domain/history.ts";
import { AssistantUnavailable, type AssistantPort } from "../ports/assistant.ts";
import type {
  ApplyResult,
  ArrangePlan,
  AuthoringPort,
  HistoryEntry,
  UndoPlan,
  CourseView,
  PageEntry,
  Explanation,
  ItemPlan,
  MaterialPlan,
  OpenedQuiz,
  QuizPlan,
  QuizTarget,
} from "../ports/authoring.ts";
import { labelFor, type CourseFolder, type WeekState } from "../../domain/course-map.ts";
import { nextItemFolder, trayReason, type DroppedFile, type TrayFile } from "../../domain/material.ts";
import { labFolderMoves, labNameWords } from "../../domain/compose.ts";
import type { FileOp } from "../../domain/plan.ts";
import { ATTACHMENTS, attachesFiles, attachmentFor, attachWords, placedForTutors } from "../../domain/attachments.ts";
import { emptyQuiz, type QuizForm } from "../../domain/quiz.ts";
import { outcomesOfPage, pageWithOutcomes } from "../../domain/outcomes.ts";
import { slugify } from "../../domain/slug.ts";
import { hasTemplateStarterText } from "../../domain/templates.ts";
import { plainWritingProblem } from "../../domain/plain-writing.ts";
import { plainFiles, plainFolder, plainKind, plainProblem, titleFromFolder, unknownWord, visibleChanges, visibleKinds } from "../../domain/plain-names.ts";
import type { CourseRulesPort } from "../ports/course-rules.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import type { MarkdownPort } from "../ports/markdown.ts";
import type { TelemetryPort } from "../ports/telemetry.ts";
import { applyPlan } from "./apply-plan.ts";
import { courseDetailsUseCases } from "./course-details.ts";
import { courseEnrollmentUseCases } from "./course-enrollment.ts";
import { outcomeUseCases } from "./outcomes.ts";
import { tutorLimitUseCases } from "./tutor-limits.ts";
import type { TutorLimitsPort } from "../ports/tutor-limits.ts";
import { tutorTrialUseCases, type LastTutorRun, type TutorTrialDeps } from "./tutor-trial.ts";
import { termUseCases } from "./term.ts";
import type { EngagementPort, WeekEngagement } from "../ports/engagement.ts";
import { labBuilderUseCases } from "./lab-builder.ts";
import { proposalUseCases } from "./proposals.ts";
import { guidedUseCases } from "./guided.ts";
import { cardUseCases } from "./cards.ts";

export interface AuthoringDeps {
  fs: FileSystemPort;
  rules: CourseRulesPort;
  assistant: AssistantPort;
  telemetry: TelemetryPort;
  /** Draws the markdown editor's preview; without it the preview is empty. */
  markdown?: MarkdownPort;
  /** Plan ids; injected so tests and replayed journeys get the same ids. */
  newId: () => string;
  /** The time a change is recorded at; injected so tests get the same times. */
  now?: () => Date;
  /** How students used the published course (ADR 0050); `none` or left out, no figures. */
  engagement?: EngagementPort;
  /** What the AI platform makes of the course's limits on its tutor (ADR 0086); left out, Studio offers none. */
  tutorLimits?: TutorLimitsPort;
  /** The tutor itself, and Tutors to build what it reads (ADR 0087); left out, there is nothing to try. */
  tutorTrial?: TutorTrialDeps;
  lastTutorRun?: LastTutorRun;
}

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const extensionOf = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase();

const joined = (folder: string, name: string) => (folder === "" ? name : `${folder}/${name}`);
const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Link files small enough to read for their address (.url, .webloc, .txt). */
const LINK_FILE = /\.(url|webloc|txt)$/i;
const LINK_LIMIT = 16 * 1024;

/** The topics of a course in reading order: the folders a week number maps onto. */
const topicsOf = (folder: CourseFolder): CourseFolder[] => [...(folder.kind === "topic" ? [folder] : []), ...folder.children.flatMap(topicsOf)];

const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "");

/** The authoring use cases over whichever adapters the composition root bound. */
/** Where a week keeps files Tutors doesn't show: a folder with no kind, which students never see (V018). */
export const WORKING_FILES = "files";

/** A file name not among `taken`: "notes.key", then "notes-2.key", "notes-3.key" ... */
function freeName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  const dot = name.lastIndexOf(".");
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let n = 2;
  while (taken.includes(`${stem}-${n}${extension}`)) n++;
  return `${stem}-${n}${extension}`;
}

export function createAuthoring(deps: AuthoringDeps): AuthoringPort {
  const { fs, rules, assistant, telemetry } = deps;
  const now = deps.now ?? (() => new Date());
  /** A page still holding starter text, from tutors-create or from a starter template, is not written yet (STU-0086). */
  const unwritten = (markdown: string) => rules.hasStarterText(markdown) || hasTemplateStarterText(markdown);
  /** The changes applied since the course opened, newest first, and which change each undo plan puts back. */
  const changes: Change[] = [];
  const undoes = new Map<string, string>();
  /** Everything in the bin, walked without following a link out of it (adapters list a link as a file). */
  const binEntries = async (): Promise<BinEntry[]> => {
    if (!(await fs.exists(BIN_FOLDER))) return [];
    const found: BinEntry[] = [];
    const walk = async (dir: string) => {
      for (const entry of await fs.list(dir)) {
        const path = `${dir}/${entry.name}`;
        found.push({ path, kind: entry.kind, ...(entry.link ? { link: true } : {}) });
        if (entry.kind === "dir" && !entry.link) await walk(path);
      }
    };
    await walk(BIN_FOLDER);
    return found;
  };

  /** Every file under a folder, at any depth. */
  const filesUnder = async (folder: string): Promise<string[]> =>
    (await Promise.all((await fs.list(folder)).map((entry) => (entry.kind === "file" ? [joined(folder, entry.name)] : filesUnder(joined(folder, entry.name)))))).flat();

  /** For each added file, the highest folder above it that holds only files the same change added. */
  const wholeFolders = async (added: readonly string[]): Promise<Map<string, string>> => {
    const adds = new Set(added);
    const found = new Map<string, string>();
    for (const path of added) {
      const parts = path.split("/");
      for (let depth = 1; depth < parts.length; depth++) {
        const folder = parts.slice(0, depth).join("/");
        if ((await filesUnder(folder)).every((file) => adds.has(file))) {
          found.set(path, folder);
          break;
        }
      }
    }
    return found;
  };
  const { cardOf, cardPages, planCard } = cardUseCases(deps);
  const { withTutorLimits, ...tutorLimits } = tutorLimitUseCases(deps);
  return {
    ...courseDetailsUseCases(deps),
    ...courseEnrollmentUseCases(deps),
    ...outcomeUseCases(deps),
    ...tutorLimits,
    ...tutorTrialUseCases(deps),
    ...termUseCases(deps),
    /** Each week's figures by its folder, only for weeks the course still has; null with no figures to show (STU-0200, STU-0201). */
    async engagement(): Promise<Record<string, WeekEngagement> | null> {
      const read = (await deps.engagement?.weeks().catch(() => null)) ?? null;
      if (read === null) return null;
      const weeks = new Set(topicsOf(await rules.buildTree(fs)).map((week) => week.path));
      const found = Object.fromEntries(read.filter((week) => weeks.has(week.path)).map((week) => [week.path, { path: week.path, students: week.students, minutes: week.minutes }]));
      return Object.keys(found).length === 0 ? null : found;
    },
    ...labBuilderUseCases(deps),
    ...proposalUseCases(deps),
    ...guidedUseCases(deps),
    async refresh(): Promise<CourseView> {
      const [tree, findings] = await Promise.all([rules.buildTree(fs), rules.validate(fs).then(withoutKindGuesses)]);
      telemetry.event("course.validated", { errors: findings.filter((f) => f.severity === "error").length, findings: findings.length });
      return { map: buildCourseMap(tree, findings), findings: errorsFirst(findings) };
    },

    planFix(given: Finding): Plan | null {
      const [finding] = withoutKindGuesses([given]);
      if (finding.suggestedName === undefined && finding.fix?.op === "write") {
        const { path, content } = finding.fix;
        return { id: deps.newId(), summary: `Add ${path}`, ops: [{ op: "write", path, content: new TextEncoder().encode(content) }] };
      }
      if (finding.suggestedName === undefined || finding.path === "") return null;
      const name = finding.path.slice(finding.path.lastIndexOf("/") + 1);
      const to = parentOf(finding.path) + finding.suggestedName;
      return { id: deps.newId(), summary: `Rename ${name} to ${finding.suggestedName}`, ops: [{ op: "move", from: finding.path, to }] };
    },

    async planFixAll(): Promise<Plan | null> {
      const fixes = withoutKindGuesses(await rules.validate(fs)).flatMap((finding) => (finding.fix === undefined ? [] : [finding.fix]));
      const depth = (path: string) => path.split("/").length;
      // Deepest first, so renaming a folder never moves a path a later rename still names.
      const moves = fixes.flatMap((fix) => (fix.op === "move" ? [fix] : [])).sort((a, b) => depth(b.from) - depth(a.from) || a.from.localeCompare(b.from));
      const writes = fixes.flatMap((fix) => (fix.op === "write" ? [{ op: "write" as const, path: fix.path, content: new TextEncoder().encode(fix.content) }] : []));
      const ops = [...moves, ...writes];
      if (ops.length === 0) return null;
      return { id: deps.newId(), summary: `Make the ${ops.length} safe fix${ops.length === 1 ? "" : "es"} the course map suggests`, ops };
    },

    async apply(accepted: Plan): Promise<ApplyResult> {
      const plan = await withTutorLimits(accepted);
      const result = await applyPlan(fs, plan);
      telemetry.event(result.ok ? "plan.applied" : "plan.rolled-back", { plan: plan.id, ops: plan.ops.length });
      if (!result.ok) return result;
      changes.unshift({ id: plan.id, summary: plan.summary, at: now().toISOString(), steps: result.undo });
      const undone = changes.find((change) => change.id === undoes.get(plan.id));
      if (undone !== undefined) undone.undoneBy = plan.id;
      return { ok: true };
    },

    async planArrange(action: ArrangeAction): Promise<ArrangePlan> {
      const planned = await rules.rewire(fs, action);
      if (!planned.ok) return { ok: false, message: planned.reason };
      if (planned.ops.length === 0) return { ok: false, message: "That is already how the course is." };
      const summary = arrangeSummary(await rules.buildTree(fs), action);
      return { ok: true, plan: { id: deps.newId(), summary, ops: planned.ops }, notes: planned.notes, select: arrangedSelection(action, planned.ops) };
    },

    history(): HistoryEntry[] {
      return changes.map(({ id, summary, at, undoneBy }) => ({ id, summary, at, undone: undoneBy !== undefined }));
    },

    async planUndo(id: string): Promise<UndoPlan> {
      const change = changes.find((entry) => entry.id === id);
      if (change === undefined) return { ok: false, message: undoProblems.unknown() };
      if (change.undoneBy !== undefined) return { ok: false, message: undoProblems.alreadyUndone() };
      if (change.steps.length === 0) return { ok: false, message: binWords.cantPutBack() };
      const ops: FileOp[] = [];
      const binned = new Set((await fs.exists(BIN_FOLDER)) ? (await fs.list(BIN_FOLDER)).map((entry) => entry.name) : []);
      const added = change.steps.flatMap((step) => (step.kind === "bin" ? [step.path] : []));
      const wholes = await wholeFolders(added);
      const binnedFolders = new Set<string>();
      // The course as the undo leaves it so far: a reorder passes through temporary names, so each move back
      // is checked against the moves before it in this plan, not only against the course as it is now.
      const gone = new Set<string>();
      const came = new Set<string>();
      const present = async (path: string) => came.has(path) || (!gone.has(path) && (await fs.exists(path)));
      for (const step of change.steps) {
        if (step.kind === "move-back") {
          if (!(await present(step.now))) return { ok: false, message: undoProblems.movedSince(step.now) };
          if (await present(step.was)) return { ok: false, message: undoProblems.occupied(step.was) };
          ops.push({ op: "move", from: step.now, to: step.was });
          came.delete(step.now);
          gone.add(step.now);
          gone.delete(step.was);
          came.add(step.was);
          continue;
        }
        // A file this change wrote: put back only what still holds exactly what it wrote.
        if (!(await fs.exists(step.path)) || !sameBytes(await fs.read(step.path), step.written)) return { ok: false, message: undoProblems.changedSince(step.path) };
        if (step.kind === "restore") {
          ops.push({ op: "write", path: step.path, content: step.content });
        } else {
          // A folder the change made, holding nothing else, goes to the bin whole rather than file by file.
          const from = wholes.get(step.path) ?? step.path;
          if (binnedFolders.has(from)) continue;
          binnedFolders.add(from);
          const name = binName(from.slice(from.lastIndexOf("/") + 1), binned);
          binned.add(name);
          ops.push({ op: "move", from, to: `${BIN_FOLDER}/${name}` });
        }
      }
      const plan = { id: deps.newId(), summary: undoSummary(change.summary), ops };
      undoes.set(plan.id, change.id);
      return { ok: true, plan };
    },

    async openQuiz(folder: string): Promise<OpenedQuiz> {
      const pages = (await fs.list(folder))
        .filter((entry) => entry.kind === "file" && extensionOf(entry.name) === "md")
        .map((entry) => entry.name)
        .sort();
      if (pages.length === 0) return { page: null, form: emptyQuiz(), leftOut: [] };
      const page = joined(folder, pages[0]);
      return { page, ...rules.readQuiz(text(await fs.read(page))) };
    },

    async planQuiz(target: QuizTarget, form: QuizForm): Promise<QuizPlan> {
      const heading = form.heading.trim() === "" ? "Quiz" : form.heading;
      const written = rules.writeQuiz({ ...form, heading });
      if (!written.ok) return written;
      const questions = plural(form.questions.length, "question");
      if ("page" in target) {
        // The outcomes the quiz assesses stay with it when the designer saves over its page (STU-0188).
        const before = (await fs.exists(target.page)) ? text(await fs.read(target.page)) : "";
        const content = new TextEncoder().encode(pageWithOutcomes(written.markdown, outcomesOfPage(before)));
        return { ok: true, plan: { id: deps.newId(), summary: `Save the quiz's ${questions} to ${target.page}`, ops: [{ op: "write", path: target.page, content }] } };
      }
      // A fresh quiz- folder in the topic, numbered when the name is taken, so nothing already there is touched.
      const taken = new Set((await fs.list(target.newIn)).map((entry) => entry.name));
      const base = `quiz-${slugify(heading) || "quiz"}`;
      let name = base;
      for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
      const page = joined(joined(target.newIn, name), "quiz.md");
      const content = new TextEncoder().encode(written.markdown);
      return { ok: true, plan: { id: deps.newId(), summary: `Add a quiz with ${questions} as ${joined(target.newIn, name)}`, ops: [{ op: "write", path: page, content }] } };
    },

    async planItem(folder: string, word: string, title: string, address = ""): Promise<ItemPlan> {
      const plain = plainKind(word);
      if (plain === undefined) return { ok: false, message: unknownWord(word) };
      const find = (node: CourseFolder): CourseFolder | undefined => (node.path === folder ? node : node.children.map(find).find((found) => found !== undefined));
      const tree = await rules.buildTree(fs);
      const parent = find(tree);
      // A group or side panel in a week holds the week's lectures and labs, as tutors-starter's units do (STU-0529).
      const above = folder.includes("/") ? folder.slice(0, folder.lastIndexOf("/")) : "";
      const inWeekGroup =
        (parent?.kind === "unit" || parent?.kind === "side") &&
        (() => {
          const holder = (node: CourseFolder): CourseFolder | undefined => (node.path === above ? node : node.children.map(holder).find((found) => found !== undefined));
          return holder(tree)?.kind === "topic";
        })();
      const fits =
        plain.goesIn === "week"
          ? parent?.kind === "topic" || (inWeekGroup && !plain.holds)
          : plain.kind === "unit"
            ? parent?.kind === "course"
            : parent?.kind === "course" || ((parent?.kind === "unit" || parent?.kind === "side") && !inWeekGroup);
      if (!fits)
        return {
          ok: false,
          message: plain.holds
            ? `A ${plain.word.toLowerCase()} goes straight in a topic, not inside another group or side panel.`
            : plain.goesIn === "week"
              ? `A ${plain.word.toLowerCase()} goes in a topic. Open the topic and add it there.`
              : plain.kind === "unit"
                ? "A section goes at the top of the course, and holds topics."
                : "A topic goes in the course or in a unit, not inside another topic.",
        };
      const problem = plainProblem(plain, title, address);
      if (problem !== null) return { ok: false, message: problem };
      const name = plainFolder(
        plain,
        title.trim(),
        (await fs.list(folder)).map((entry) => entry.name),
      );
      const at = joined(folder, name);
      const ops: FileOp[] = plainFiles(plain, title.trim(), address.trim()).map((file) => ({
        op: "write",
        path: joined(at, file.path),
        content: new TextEncoder().encode(file.content),
      }));
      return { ok: true, folder: at, plan: { id: deps.newId(), summary: `Add the ${plain.word.toLowerCase()} "${title.trim()}" as ${at}`, ops } };
    },

    async planVisible(folder: string, word: string): Promise<ItemPlan> {
      const plain = plainKind(word);
      if (plain === undefined) return { ok: false, message: unknownWord(word) };
      const tree = await rules.buildTree(fs);
      const parentPath = folder.includes("/") ? folder.slice(0, folder.lastIndexOf("/")) : "";
      const find = (node: CourseFolder, path: string): CourseFolder | undefined =>
        node.path === path ? node : node.children.map((child) => find(child, path)).find((found) => found !== undefined);
      const parent = find(tree, parentPath);
      const own = parent?.children.find((child) => child.path === folder);
      if (parent === undefined || own === undefined) return { ok: false, message: "Studio can't find that folder any more. Check the course again." };
      if (own.kind !== null) return { ok: false, message: `Students already see this as a ${(labelFor(own.kind) ?? own.kind).toLowerCase()}.` };
      const grand = parentPath === "" ? undefined : find(tree, parentPath.includes("/") ? parentPath.slice(0, parentPath.lastIndexOf("/")) : "");
      const inWeek = parent.kind === "topic" || ((parent.kind === "unit" || parent.kind === "side") && grand?.kind === "topic");
      const scope = inWeek ? "week" : ["course", "unit", "side"].includes(parent.kind ?? "") ? "course" : null;
      const offered = scope === null ? [] : visibleKinds(scope);
      if (!offered.includes(plain)) {
        if (offered.length === 0) return { ok: false, message: "This sits inside something students can't see. Sort that out first." };
        const names = offered.map((p) => p.word);
        return {
          ok: false,
          message: `Here it can be ${
            names.length === 1
              ? `a ${names[0].toLowerCase()}`
              : `${names
                  .slice(0, -1)
                  .map((n) => `a ${n.toLowerCase()}`)
                  .join(", ")} or a ${names[names.length - 1].toLowerCase()}`
          }.`,
        };
      }
      const title = titleFromFolder(own.name);
      const name = plainFolder(
        plain,
        title,
        parent.children.filter((child) => child.path !== folder).map((child) => child.name),
      );
      const at = joined(parentPath, name);
      const changes = visibleChanges(
        plain,
        title,
        own.files.map((file) => file.name),
      );
      const ops: FileOp[] = [
        ...changes.moves.map((move) => ({ op: "move" as const, from: joined(folder, move.from), to: joined(folder, move.to) })),
        ...changes.writes.map((file) => ({ op: "write" as const, path: joined(folder, file.path), content: new TextEncoder().encode(file.content) })),
        { op: "move", from: folder, to: at },
      ];
      return { ok: true, folder: at, plan: { id: deps.newId(), summary: `Make "${title}" a ${plain.word.toLowerCase()} students see, as ${at}`, ops } };
    },

    async pages(folder: string): Promise<PageEntry[]> {
      const paths = (await fs.list(folder))
        .filter((entry) => entry.kind === "file" && extensionOf(entry.name) === "md")
        .map((entry) => joined(folder, entry.name))
        .sort();
      const cards = await cardPages(paths);
      return Promise.all(paths.map(async (path) => ({ path, written: !unwritten(text(await fs.read(path))), ...(cards.has(path) ? { card: true } : {}) })));
    },

    async binContents(): Promise<string[]> {
      return (await binEntries()).filter((entry) => entry.kind === "file" || entry.link === true).map((entry) => entry.path);
    },

    async planLabNames(): Promise<ArrangePlan> {
      const moves = labFolderMoves(await rules.buildTree(fs));
      if (moves.length === 0) return { ok: false, message: labNameWords.none };
      const ops = moves.map((move) => ({ op: "move" as const, ...move }));
      return { ok: true, plan: { id: deps.newId(), summary: labNameWords.summary(moves.length), ops }, notes: [], select: "" };
    },

    async planEmptyBin(): Promise<ArrangePlan> {
      const entries = await binEntries();
      const files = entries.filter((entry) => entry.kind === "file" || entry.link === true).length;
      if (entries.length === 0) return { ok: false, message: binWords.empty() };
      return { ok: true, plan: { id: deps.newId(), summary: binWords.summary(files), ops: emptyBinOps(entries) }, notes: [binWords.warning()], select: "" };
    },

    async files(folder: string): Promise<string[]> {
      if (folder !== "" && !(await fs.exists(folder))) return [];
      return (await fs.list(folder))
        .filter((entry) => entry.kind === "file" && extensionOf(entry.name) !== "md" && !entry.name.startsWith("."))
        .map((entry) => joined(folder, entry.name))
        .sort();
    },

    watch(onChange: () => void): () => void {
      // A save in another app touches several files at once; one reading after they settle is enough.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const stop = fs.watch(() => {
        clearTimeout(timer);
        timer = setTimeout(onChange, 300);
      });
      return () => {
        clearTimeout(timer);
        stop();
      };
    },

    async weekStates(): Promise<Record<string, WeekState>> {
      const weeks = topicsOf(await rules.buildTree(fs));
      const pagesUnder = (folder: CourseFolder): string[] => [
        ...folder.files.filter((file) => extensionOf(file.name) === "md").map((file) => file.path),
        ...folder.children.filter((child) => child.kind !== null).flatMap(pagesUnder),
      ];
      const states: Record<string, WeekState> = {};
      for (const week of weeks) {
        if (!week.children.some((child) => child.kind !== null)) states[week.path] = "empty";
        else {
          const starters = await Promise.all(pagesUnder(week).map(async (path) => unwritten(text(await fs.read(path)))));
          states[week.path] = starters.some(Boolean) ? "not-written" : "written";
        }
      }
      return states;
    },

    async openPage(path: string) {
      const markdown = text(await fs.read(path));
      const card = await cardOf(path, markdown);
      return { path, markdown, plainProblem: plainWritingProblem(markdown), ...(card ? { card } : {}) };
    },

    planCard,

    renderPage: (markdown: string) => deps.markdown?.render(markdown) ?? "",

    async attach(page, file, pending = []) {
      const folder = page.includes("/") ? page.slice(0, page.lastIndexOf("/")) : "";
      if (!attachesFiles(folder)) return { ok: false, message: attachWords.notHere };
      if (file.bytes.length === 0) return { ok: false, message: attachWords.empty(file.path.slice(file.path.lastIndexOf("/") + 1)) };
      const archives = joined(folder, ATTACHMENTS);
      const taken = new Set([
        ...((await fs.exists(archives)) ? (await fs.list(archives)).map((entry) => entry.name) : []),
        ...pending.filter((attachment) => attachment.path.startsWith(`${archives}/`)).map((attachment) => attachment.path.slice(archives.length + 1)),
      ]);
      return { ok: true, attachment: attachmentFor(folder, file, taken) };
    },

    async planPage(opened, markdown, attachments = []) {
      if (text(await fs.read(opened.path)) !== opened.markdown)
        return { ok: false, message: "This page changed on your computer after you opened it. Close it and open it again so nothing is lost." };
      // An attachment whose link the lecturer took out again isn't saved.
      const linked = attachments.filter((attachment) => markdown.includes(`](${attachment.address}`));
      if (markdown === opened.markdown && linked.length === 0) return { ok: false, message: "There are no changes to save." };
      const files = linked.length === 0 ? "" : ` and attach ${linked.length === 1 ? baseName(linked[0].path) : `${linked.length} files`}`;
      return {
        ok: true,
        plan: {
          id: deps.newId(),
          summary: `Save your changes to ${opened.path}${files}`,
          ops: [
            ...linked.map((attachment) => ({ op: "write" as const, path: attachment.path, content: attachment.bytes })),
            { op: "write", path: opened.path, content: new TextEncoder().encode(markdown) },
          ],
        },
      };
    },

    async planMaterial(folder: string, dropped: DroppedFile[]): Promise<MaterialPlan> {
      const onTopic = folder !== "";
      const shape = rules.shapeMaterial(
        dropped.map((file) => (LINK_FILE.test(file.path) && file.bytes.length <= LINK_LIMIT ? { path: file.path, text: text(file.bytes) } : { path: file.path })),
        onTopic,
      );
      const bytesOf = new Map(dropped.map((file) => [file.path, file.bytes]));
      const tray: TrayFile[] = [...shape.tray];
      const topics = onTopic ? [] : topicsOf(await rules.buildTree(fs));
      const taken = new Map<string, string[]>();
      const ops: FileOp[] = [];
      const placed: MaterialPlan["placed"] = [];
      for (const item of shape.items) {
        const topic = onTopic ? folder : topics[(item.week ?? 0) - 1]?.path;
        if (topic === undefined) {
          tray.push(...item.copies.map((copy) => ({ path: copy.from, reason: "no-topic" as const, week: item.week ?? undefined })));
          continue;
        }
        if (!taken.has(topic))
          taken.set(
            topic,
            (await fs.list(topic)).map((entry) => entry.name),
          );
        const name = nextItemFolder(item.kind, taken.get(topic)!);
        taken.get(topic)!.push(name);
        const at = joined(topic, name);
        for (const write of item.writes) ops.push({ op: "write", path: joined(at, write.path), content: new TextEncoder().encode(write.content) });
        for (const copy of item.copies) ops.push({ op: "write", path: joined(at, copy.to), content: bytesOf.get(copy.from)! });
        placed.push({ title: item.title, label: labelFor(item.kind) ?? item.kind, folder: at });
      }
      // A file of a kind Tutors doesn't show is still kept, never opened: in the week's working-files folder,
      // which the course map then flags in the rules' own words (V018).
      const kept = tray.filter((file) => file.reason === "unknown-kind");
      if (kept.length > 0) {
        const at = joined(folder, WORKING_FILES);
        const names = (await fs.exists(at)) ? (await fs.list(at)).map((entry) => entry.name) : [];
        for (const file of kept) {
          const name = freeName(file.path.slice(file.path.lastIndexOf("/") + 1), names);
          names.push(name);
          ops.push({ op: "write", path: joined(at, name), content: bytesOf.get(file.path)! });
          placed.push({ title: name, label: "Working file", folder: at });
        }
      }
      tray.splice(0, tray.length, ...tray.filter((file) => file.reason !== "unknown-kind"));
      const where = onTopic ? folder : "the course";
      const items = placed.filter((entry) => entry.label !== "Working file").length;
      const working = placed.length - items;
      const what = [...(items > 0 ? [plural(items, "item")] : []), ...(working > 0 ? [plural(working, "working file")] : [])].join(" and ");
      const plan = ops.length === 0 ? null : { id: deps.newId(), summary: `Add ${what} to ${where}`, ops: placedForTutors(ops) };
      return { plan, placed, tray: tray.map((file) => ({ ...file, message: trayReason(file) })) };
    },

    async explain(finding: Finding): Promise<Explanation> {
      try {
        const text = await assistant.explain(finding);
        return text === "" ? { text: finding.message, by: "rules", problem: "" } : { text, by: "assistant", problem: "" };
      } catch (error) {
        if (!(error instanceof AssistantUnavailable)) throw error;
        return { text: finding.message, by: "rules", problem: error.message };
      }
    },
  };
}
