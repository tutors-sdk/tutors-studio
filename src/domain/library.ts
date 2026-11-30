import type { CourseFolder } from "./course-map.ts";
import type { Finding } from "./finding.ts";

/**
 * The lecturer's library (ADR 0061): folders on this computer that Studio searches for Tutors courses, so a
 * course can be put together from material they and their colleagues already have. Studio only reads them.
 */

/** How deep below a library folder Studio looks for a course. Deep enough for Documents/Teaching/2026/module. */
export const LIBRARY_DEPTH = 6;

/**
 * Folders never searched, besides anything hidden: they hold software, not courses (STU-0303). Dependencies,
 * Tutors' build output and other tools' build output, Python environments, and the system's own folders. A
 * course inside one of these is still found when the lecturer adds that folder itself.
 */
export const NEVER_SEARCHED: readonly string[] = [
  "node_modules",
  "json",
  "html",
  "_site",
  "target",
  "dist",
  "build",
  "obj",
  "bin",
  "out",
  "__pycache__",
  "venv",
  "site-packages",
  "Pods",
  "DerivedData",
  "AppData",
  "System Volume Information",
];
const neverSearched = new Set(NEVER_SEARCHED);

/** How names start of folders never searched: hidden ones, and the ones Windows keeps for itself ($RECYCLE.BIN). */
export const NEVER_SEARCHED_STARTS: readonly string[] = [".", "$"];

/** Whether Studio looks inside a folder of this name for courses. Pure. */
export const searchedFolder = (name: string): boolean => !NEVER_SEARCHED_STARTS.some((start) => name.startsWith(start)) && !neverSearched.has(name);

/** The files that end a search where they are: a folder registry (ADR 0063) or a course. */
export const LIBRARY_MARKERS = ["registry.json", "course.md"] as const;

/**
 * How a library search is going (STU-0301): looking through a library folder (folders opened so far, courses
 * found so far), or checking the courses it found, one after another.
 */
export type LibraryProgress =
  { stage: "looking"; library: string; looked: number; found: number } | { stage: "checking"; library: string; checking: number; of: number; course: string };

const plural = (n: number, one: string) => `${n.toLocaleString("en")} ${one}${n === 1 ? "" : "s"}`;

/** A library search's progress as one line: "Looking in Teaching: 1,204 folders so far, 3 courses found". Pure. */
export function libraryProgressLine(progress: LibraryProgress): string {
  if (progress.stage === "looking") return `Looking in ${lastPart(progress.library)}: ${plural(progress.looked, "folder")} so far, ${plural(progress.found, "course")} found`;
  return `Checking ${progress.checking} of ${progress.of}: ${progress.course}`;
}

/** What a search of one library folder found, before any course is checked: once it is done looking (STU-0301). Pure. */
export const lookedLine = (library: string, looked: number, found: number): string =>
  `Looked in ${plural(looked, "folder")} in ${lastPart(library)} and found ${plural(found, "course")}.`;

/** Ready: no error findings, so its items can go into another course. Needs fixing: at least one error. */
export type LibraryGroup = "ready" | "needs-fixing";

/** One learning object inside a library course that can be added to another course. */
export interface LibraryItem {
  /** Relative to its course's folder, "/"-separated. */
  path: string;
  kind: string;
  /** The title its card shows, or its folder's name when it has none. */
  title: string;
  /** How many error findings are in it, in a course that needs fixing; absent when there are none (STU-0451). */
  problems?: number;
  /** A link to another Tutors course, by the course's id (STU-0453): a card that opens that course, not material to copy. */
  linksTo?: string;
  /** How many links to other courses are in it; absent when there are none (STU-0453). */
  links?: number;
}

/**
 * The id of the Tutors course a web link opens, or null when it opens something else: "…/course/<id>", on any
 * host or none, as Tutors reads a portfolio's links. Pure.
 */
export function courseLinkOf(weburl: string): string | null {
  const address = weburl.trim().split(/\s/)[0] ?? "";
  return /(?:^|\/)course\/([^/?#]+)\/?(?:[?#].*)?$/.exec(address)?.[1] ?? null;
}

/** The library course a course link opens, when the library has it: by its folder's name, or a name the id ends with. Pure. */
export function linkedCourse(courses: readonly LibraryCourse[], id: string): LibraryCourse | null {
  const name = (course: LibraryCourse) => course.entry?.name ?? lastPart(course.path === "" ? course.library : course.path);
  return courses.find((course) => name(course) === id) ?? courses.find((course) => id.endsWith(`-${name(course)}`)) ?? null;
}

/** Whether an item can go into another course: it has no error finding in it (STU-0450, STU-0451). Pure. */
export const lendable = (item: LibraryItem): boolean => !item.problems && item.linksTo === undefined && !item.links;

/** Why an item can't be copied: a problem in it (STU-0452), or it is, or holds, a link to another course (STU-0455). Pure. */
export function heldBack(item: LibraryItem, course: string): string {
  if (item.problems)
    return `${item.title} in ${course} has ${item.problems} problem${item.problems === 1 ? "" : "s"} to fix before it can be copied. Open ${course}, and Check shows what to fix.`;
  // A link to another course would copy only the link (STU-0455).
  if (item.linksTo !== undefined) return `${item.title} in ${course} is a link to the course ${item.linksTo}, not material to copy. Pick its lectures and labs from that course.`;
  return `${item.title} in ${course} holds links to other courses, which would copy only the links. Pick the lectures and labs inside it instead.`;
}

/** A stored folder of a registry entry (ADR 0063): a top-level learning object of the course, or the course's own root files (path ""). */
export interface StoredFolder {
  path: string;
  /** "sha256:<hex>" over its files, path and bytes, in path order. Its files are at items/<hex>/ in the registry. */
  digest: string;
}

/** Where a library course that came out of a folder registry is kept, and what it was shared under (ADR 0063). */
export interface RegistryEntryOf {
  /** The registry's folder, relative to the library folder ("" when the library folder is the registry). */
  registry: string;
  publisher: string;
  name: string;
  version: number;
  /** An SPDX identifier or expression. */
  licence: string;
  /** The title of the course it was shared from. */
  from: string;
  folders: StoredFolder[];
}

/** A Tutors course found in a library folder, or an entry of a folder registry in one. */
export interface LibraryCourse {
  /** The library folder it was found in, as the lecturer added it. */
  library: string;
  /** Relative to the library folder, "/"-separated; "" when the library folder is the course. */
  path: string;
  /** Its title (course.md's first line), or its folder's name. */
  title: string;
  group: LibraryGroup;
  errors: number;
  warnings: number;
  /** Every week, unit and item in it, outermost first; in a course that needs fixing, each says how many problems are in it (STU-0450). */
  items: LibraryItem[];
  /** Set when it is an entry of a folder registry: its files are stored by digest, not as a course folder. */
  entry?: RegistryEntryOf;
}

/** A library folder Studio couldn't search, with why (STU-0265). */
export interface UnreadLibrary {
  library: string;
  message: string;
}

export interface Library {
  courses: LibraryCourse[];
  unread: UnreadLibrary[];
  /** The lecturer stopped the search before it ended: what it found up to then (STU-0305). */
  stopped?: boolean;
}

/** What Studio found in the library when it last looked, kept so the library shows at once next time (STU-0328). */
export interface RememberedLibrary {
  /** When it last looked (ISO time). */
  looked: string;
  library: Library;
  /** How Studio read the courses then; a library read before LIBRARY_READING is looked through again. */
  reading?: number;
}

/**
 * How Studio reads a library course now: 2 counts the problems in each item and marks links to other courses
 * (STU-0450, STU-0453). A library remembered from an older reading would offer what can't be copied, so it is read again.
 */
export const LIBRARY_READING = 2;

/** What was remembered, when it was read the way Studio reads a library now; null otherwise. Pure. */
export const currentReading = (remembered: RememberedLibrary | null): RememberedLibrary | null => (remembered?.reading === LIBRARY_READING ? remembered : null);

/** Whether something found belongs to a library folder: the folder itself, or a folder inside it. */
const within = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);

/**
 * The library with what was found in `folders` replaced by a fresh look at them (STU-0329), or dropped when
 * `fresh` is null (STU-0330); what was found in the other folders stays. Pure.
 */
export function relooked(kept: Library, folders: readonly string[], fresh: Library | null): Library {
  const other = (path: string) => !folders.some((folder) => within(path, folder));
  return {
    courses: libraryOrder([...kept.courses.filter((course) => other(course.library)), ...(fresh?.courses ?? [])]),
    unread: [...kept.unread.filter((unread) => other(unread.library)), ...(fresh?.unread ?? [])],
  };
}

/** The remembered library, for the folders in the library now: what was found in a folder since taken out is left off. Pure. */
export const rememberedIn = (remembered: Library, folders: readonly string[]): Library => ({
  courses: remembered.courses.filter((course) => folders.some((folder) => within(course.library, folder))),
  unread: remembered.unread.filter((unread) => folders.some((folder) => within(unread.library, folder))),
});

/** The group a course's findings put it in. Pure. */
export const groupOf = (findings: readonly Finding[]): LibraryGroup => (findings.some((finding) => finding.severity === "error") ? "needs-fixing" : "ready");

/** The kinds that can be taken out of one course and put in another: everything but the course itself. */
const movable = (kind: string | null): kind is string => kind !== null && kind !== "course";

/**
 * Every learning object in a course's tree, outermost first, as the library lists them; each with how many error
 * findings are in its folder or below it, when there are any (STU-0450). Pure.
 */
export function itemsOf(tree: CourseFolder, findings: readonly Finding[] = [], courseLinks: Readonly<Record<string, string>> = {}): LibraryItem[] {
  const items: LibraryItem[] = [];
  const errors = findings.filter((finding) => finding.severity === "error");
  const walk = (folder: CourseFolder) => {
    for (const child of folder.children) {
      if (!movable(child.kind)) continue;
      const problems = errors.filter((finding) => within(finding.path, child.path)).length;
      const linksTo = courseLinks[child.path];
      // A link to another course is that course's card, not material; what holds one isn't copied whole (STU-0453).
      const links = Object.keys(courseLinks).filter((path) => path !== child.path && within(path, child.path)).length;
      items.push({
        path: child.path,
        kind: child.kind,
        title: child.title?.trim() || child.name,
        ...(problems > 0 ? { problems } : {}),
        ...(linksTo !== undefined ? { linksTo } : {}),
        ...(links > 0 ? { links } : {}),
      });
      walk(child);
    }
  };
  walk(tree);
  return items;
}

/** The last part of a path, "/" or "\\" separated. Pure. */
export const lastPart = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** A library course as one line: "Ready: Web Development 2 (12 items, 2 warnings)". Pure. */
export function libraryLine(course: LibraryCourse): string {
  const where = course.path === "" ? lastPart(course.library) : course.path;
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  if (course.entry)
    return `Shared: ${course.title} as ${course.entry.publisher}/${course.entry.name} version ${course.entry.version}, ${course.entry.licence} (${count(course.items.length, "item")})`;
  if (course.group === "needs-fixing") {
    const usable = course.items.filter(lendable).length;
    return `Needs fixing: ${course.title} in ${where} (${count(course.errors, "problem")} to fix; ${usable} of ${count(course.items.length, "item")} can be used now)`;
  }
  const warnings = course.warnings === 0 ? "" : `, ${count(course.warnings, "warning")}`;
  return `Ready: ${course.title} in ${where} (${count(course.items.length, "item")}${warnings})`;
}

/** Ready courses first, then those that need fixing, each by title. Pure. */
export const libraryOrder = (courses: readonly LibraryCourse[]): LibraryCourse[] =>
  [...courses].sort((a, b) => (a.group === b.group ? a.title.localeCompare(b.title) || a.path.localeCompare(b.path) : a.group === "ready" ? -1 : 1));
