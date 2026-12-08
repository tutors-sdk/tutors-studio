import { placedForTutors } from "../../domain/attachments.ts";
import { courseFolderName } from "../../domain/new-course.ts";
import { trayReason, type DroppedFile } from "../../domain/material.ts";
import type { Plan } from "../../domain/plan.ts";
import type { CourseRulesPort } from "../ports/course-rules.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import { applyPlan } from "./apply-plan.ts";

/** What a lecturer tells Studio about a folder of material it makes a course from. */
export interface LoadAnswers {
  name: string;
  lecturer: string;
  /** The Monday teaching starts (YYYY-MM-DD), or null for a course with no calendar yet. */
  start: string | null;
}

/**
 * A folder the lecturer pointed at: a Tutors course Studio opens as it is (`at` the folder inside it that holds the
 * course, "" for the folder itself), or their own material to make a course from.
 */
export type LoadedFolder = { kind: "course"; at: string } | { kind: "material"; files: DroppedFile[] };

/** Folders that are never material: version control, editors, dependencies and Tutors' own build output. */
const SKIPPED = new Set([".git", ".github", ".vscode", ".idea", "node_modules", "json", "html", "_site", ".netlify"]);
const LINK_FILE = /\.(url|webloc|txt)$/i;
const LINK_LIMIT = 16 * 1024;

/**
 * Reads a folder the lecturer pointed at. One with a course.md is a Tutors course, and so is one whose only content
 * is a folder with a course.md, as unzipping a tutors.dev/create download makes it (STU-0561); anything else is
 * material, read whole.
 */
export async function readLoadedFolder(fs: FileSystemPort): Promise<LoadedFolder> {
  if (await fs.exists("course.md")) return { kind: "course", at: "" };
  const top = (await fs.list("")).filter((entry) => !entry.name.startsWith(".") && entry.name !== "__MACOSX");
  if (top.length === 1 && top[0].kind === "dir" && (await fs.exists(`${top[0].name}/course.md`))) return { kind: "course", at: top[0].name };
  const files: DroppedFile[] = [];
  const walk = async (dir: string) => {
    for (const entry of await fs.list(dir)) {
      if (entry.name.startsWith(".") || SKIPPED.has(entry.name)) continue;
      const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
      if (entry.kind === "dir") await walk(path);
      else files.push({ path, bytes: await fs.read(path) });
    }
  };
  await walk("");
  return { kind: "material", files };
}

/**
 * The material with every course export in it (a Moodle backup or a Common Cartridge) replaced by the folder of
 * material it holds, beside where the export was, so its sections become weeks like any other folder. The first
 * export Studio can't read stops the load, named.
 */
export function unpackExports(rules: CourseRulesPort, files: readonly DroppedFile[]): { ok: true; files: DroppedFile[] } | { ok: false; message: string } {
  const out: DroppedFile[] = [];
  for (const file of files) {
    const name = file.path.slice(file.path.lastIndexOf("/") + 1);
    const unpacked = rules.unpackExport(name, file.bytes);
    if (unpacked === null) out.push(file);
    else if (!unpacked.ok) return { ok: false, message: `Studio couldn't read ${file.path}: ${unpacked.message} Nothing was created.` };
    else {
      const dir = file.path.slice(0, file.path.length - name.length);
      out.push(...unpacked.files.map((inner) => ({ path: `${dir}${inner.path}`, bytes: inner.bytes })));
    }
  }
  return { ok: true, files: out };
}

export interface LoadPlan {
  folder: string;
  plan: Plan;
  weeks: number;
  items: number;
  /** The .zip a Tutors course was copied from as it is (STU-0560); absent when the material was laid out in weeks. */
  zip?: string;
  /** Files Studio leaves where they are, with the reason, for the lecturer to place by hand. */
  tray: { path: string; message: string }[];
}

export type LoadProblem = { field: "name" | "start" | "material"; message: string };

/**
 * The one .zip among the material that holds a Tutors course, as tutors.dev/create downloads one (STU-0560): its
 * path, the folder name inside it, and the course's files. Null when there is none, or more than one to choose from.
 */
export function zippedCourseIn(rules: CourseRulesPort, files: readonly DroppedFile[]): { path: string; top: string; files: DroppedFile[] } | null {
  const found = files.flatMap((file) => {
    const course = rules.courseInZip(file.path.slice(file.path.lastIndexOf("/") + 1), file.bytes);
    return course === null ? [] : [{ path: file.path, ...course }];
  });
  return found.length === 1 ? found[0] : null;
}

/** The plan for a course copied out of its .zip exactly as it is: no weeks laid out, nothing renamed (STU-0560). */
function planZippedCourse(answers: LoadAnswers, zipped: { path: string; files: DroppedFile[] }, others: readonly DroppedFile[], newId: () => string): LoadPlan {
  const topics = new Set(zipped.files.map((file) => file.path.split("/")[0]).filter((name) => name.startsWith("topic")));
  const files = `${zipped.files.length} file${zipped.files.length === 1 ? "" : "s"}`;
  return {
    folder: courseFolderName(answers),
    plan: {
      id: newId(),
      summary: `Create ${answers.name.trim()}: the Tutors course in ${zipped.path}, as it is, ${files}`,
      ops: zipped.files.map((file) => ({ op: "write" as const, path: file.path, content: file.bytes })),
    },
    weeks: topics.size,
    items: zipped.files.length,
    zip: zipped.path,
    tray: others.map((file) => ({ path: file.path, message: `Studio made the course from ${zipped.path}; this file stays in your folder.` })),
  };
}

const isRealDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text;

/**
 * The plan for a new course made from a folder of material: every file written fresh into a folder named
 * after the course. The folder the material came from is only read. Nothing is written here (ADR 0004).
 */
export function planLoadedCourse(
  rules: CourseRulesPort,
  answers: LoadAnswers,
  files: readonly DroppedFile[],
  newId: () => string,
): { ok: true; load: LoadPlan } | { ok: false; problems: LoadProblem[] } {
  const problems: LoadProblem[] = [];
  if (courseFolderName(answers) === "") problems.push({ field: "name", message: "Give the course a name with at least one letter or number." });
  if (answers.start !== null && !isRealDate(answers.start)) problems.push({ field: "start", message: "Choose the date teaching starts, or leave it empty." });
  const zipped = zippedCourseIn(rules, files);
  if (zipped !== null) {
    if (problems.length > 0) return { ok: false, problems };
    return {
      ok: true,
      load: planZippedCourse(
        answers,
        zipped,
        files.filter((file) => file.path !== zipped.path),
        newId,
      ),
    };
  }
  const unpacked = unpackExports(rules, files);
  if (!unpacked.ok) return { ok: false, problems: [...problems, { field: "material", message: unpacked.message }] };
  files = unpacked.files;
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
  const laid = rules.importCourse(
    answers,
    files.map((file) => (LINK_FILE.test(file.path) && file.bytes.length <= LINK_LIMIT ? { path: file.path, text: text(file.bytes) } : { path: file.path })),
  );
  if (laid.items === 0)
    problems.push({
      field: "material",
      message:
        "Studio found nothing in this folder it can place in a week. It looks for slides (PDF), notes (Markdown or Word), labs, zips and links with a week number in their names, or a course exported from Moodle (.mbz) or another learning platform (.imscc).",
    });
  if (problems.length > 0) return { ok: false, problems };
  const encoder = new TextEncoder();
  const bytesOf = new Map(files.map((file) => [file.path, file.bytes]));
  const ops = placedForTutors([
    ...laid.files.map((file) => ({ op: "write" as const, path: file.path, content: encoder.encode(file.content) })),
    ...laid.copies.map((copy) => ({ op: "write" as const, path: copy.to, content: bytesOf.get(copy.from)! })),
  ]);
  const weeks = `${laid.weeks} week${laid.weeks === 1 ? "" : "s"}`;
  return {
    ok: true,
    load: {
      folder: courseFolderName(answers),
      plan: { id: newId(), summary: `Create ${answers.name.trim()} from your material: ${weeks}, ${laid.items} item${laid.items === 1 ? "" : "s"}`, ops },
      weeks: laid.weeks,
      items: laid.items,
      tray: laid.tray.map((file) => ({ path: file.path, message: trayReason(file) })),
    },
  };
}

export interface LoadCourseDeps {
  rules: CourseRulesPort;
  newId: () => string;
  /** Makes the empty folder for the course and returns the file system rooted at it; fails, creating nothing, when it exists. */
  makeFolder: (name: string) => Promise<FileSystemPort>;
}

export type LoadResult = { ok: true; folder: string; fs: FileSystemPort; load: LoadPlan } | { ok: false; problems: LoadProblem[]; reason: string };

/** Makes the course a folder of material describes: makes its folder, then applies the plan whole. */
export async function createLoadedCourse(deps: LoadCourseDeps, answers: LoadAnswers, files: readonly DroppedFile[]): Promise<LoadResult> {
  const planned = planLoadedCourse(deps.rules, answers, files, deps.newId);
  if (!planned.ok) return { ok: false, problems: planned.problems, reason: planned.problems[0].message };
  let fs: FileSystemPort;
  try {
    fs = await deps.makeFolder(planned.load.folder);
  } catch (error) {
    return { ok: false, problems: [], reason: `Nothing was created: ${error instanceof Error ? error.message : String(error)}` };
  }
  const applied = await applyPlan(fs, planned.load.plan);
  if (!applied.ok) return { ok: false, problems: [], reason: `The course wasn't created: ${applied.blockedBy} (${applied.reason})` };
  return { ok: true, folder: planned.load.folder, fs, load: planned.load };
}
