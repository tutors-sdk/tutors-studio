import { borrowable } from "./borrow.ts";
import { labelFor } from "./course-map.ts";
import { lendable, type Library, type LibraryCourse, type LibraryItem } from "./library.ts";

/**
 * Searching the library by name from inside a week (STU-0445 to STU-0448): an index of every week and item in
 * the ready library courses, found by the words of their names, so a lecturer adds what is relevant to the week
 * they are working on without leaving it. Pure.
 */

/** One week or item that can go into a week, with the words it is found by. */
export interface LibraryEntry {
  course: LibraryCourse;
  item: LibraryItem;
  /** The week it sits in, by title, or null when it is a week or sits outside one. */
  week: string | null;
  /** The words of its own title and folder name. */
  own: string[];
  /** Its kind's word ("lab", "lecture"), its week's title and its course's title: found by, but ranked lower. */
  around: string[];
}

/** How many matches a search shows at most, best first. */
export const MOST_FOUND = 25;

/** A name's words, lower case, without accents, split at anything that isn't a letter or digit. Pure. */
export const wordsOf = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Whether the parent folder holds the path. */
const inside = (path: string, folder: string) => path.startsWith(`${folder}/`);

/**
 * The library's index (STU-0446): every week and item of each course that a week can take, outermost first. What
 * has a problem in it isn't lent until it is fixed (STU-0450), and a whole unit doesn't go into a week. Pure.
 */
export function libraryIndex(library: Library): LibraryEntry[] {
  const entries: LibraryEntry[] = [];
  for (const course of library.courses) {
    for (const item of course.items) {
      if (!borrowable(item) || item.kind === "unit" || !lendable(item)) continue;
      const week = item.kind === "topic" ? null : (course.items.filter((other) => other.kind === "topic" && inside(item.path, other.path)).pop()?.title ?? null);
      entries.push({
        course,
        item,
        week,
        own: [...wordsOf(item.title), ...wordsOf(item.path.split("/").pop() ?? "")],
        around: [...wordsOf(labelFor(item.kind) ?? item.kind), ...wordsOf(week ?? ""), ...wordsOf(course.title)],
      });
    }
  }
  return entries;
}

/**
 * The entries whose names hold every word typed (STU-0446), each word matching the start of a word of the name,
 * best first: a title that starts with what was typed, then the most words found in its own name, then by title.
 * At most `most`. Nothing typed finds nothing. Pure.
 */
export function findInLibrary(index: readonly LibraryEntry[], typed: string, most = MOST_FOUND): LibraryEntry[] {
  const words = wordsOf(typed);
  if (words.length === 0) return [];
  const starts = (names: readonly string[], word: string) => names.some((name) => name.startsWith(word));
  const scored: { entry: LibraryEntry; score: number }[] = [];
  for (const entry of index) {
    if (!words.every((word) => starts(entry.own, word) || starts(entry.around, word))) continue;
    const own = words.filter((word) => starts(entry.own, word)).length;
    const leads = wordsOf(entry.item.title).join(" ").startsWith(words.join(" ")) ? 1 : 0;
    scored.push({ entry, score: leads * 100 + own });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.item.title.localeCompare(b.entry.item.title) || a.entry.course.title.localeCompare(b.entry.course.title))
    .slice(0, most)
    .map((found) => found.entry);
}

/** A found entry's name as the lecturer reads it: "Lab: Setup". Pure. */
export const foundLine = (entry: LibraryEntry): string => `${labelFor(entry.item.kind)}: ${entry.item.title}`;

/** Where a found entry is: "Week 1, Web Development", or the course alone for a week or what sits outside one. Pure. */
export const foundWhere = (entry: LibraryEntry): string => (entry.week === null ? entry.course.title : `${entry.week}, ${entry.course.title}`);

/** What the search says under the box (STU-0446): how many it found, or that nothing matched. Pure. */
export function foundCount(found: number, typed: string, most = MOST_FOUND): string {
  if (found === 0) return `Nothing in your library is called "${typed.trim()}". Try fewer or shorter words.`;
  if (found >= most) return `The first ${most} matches. Add a word to narrow them.`;
  return `${found} match${found === 1 ? "" : "es"}.`;
}
