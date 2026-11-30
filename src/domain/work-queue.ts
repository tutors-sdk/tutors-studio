/**
 * The helper's queue of work (ADR 0076): what a task remembers of where it was asked, how it is named while
 * it waits, and how writing asked for a page goes into that page later, when the lecturer is back on it.
 * Nothing here writes to a course; words go into an editor, and only Save and an accepted plan write a page.
 */
import type { PageOnScreen, WriteInto } from "./page-writing.ts";

/** Where a task was asked from, kept with it so it runs with that context wherever the lecturer goes (STU-0398). */
export interface TaskPlace {
  /** The course's folder, as Studio opens it again; null when no course was open. */
  courseKey: string | null;
  /** The course's title; null when no course was open. */
  course: string | null;
  /** The week or item selected ("" for the course's home). */
  path: string;
  /** The screen, as the helper names it to the assistant ("Writing a page", "Check and publish" ...). */
  where: string;
  /** The weeks and items from the course's home to the one selected. */
  trail: string[];
  /** The page open in an editor, and which editor; null when none was. */
  page: { path: string; title: string; editor: "writing" | "editing" } | null;
}

export type TaskKind = "ask" | "write";

/**
 * How a task stands: waiting its turn, being worked on, written and waiting to go into its page ("ready"),
 * finished, failed (with why), or taken out of the queue before it ran.
 */
export type TaskState = "waiting" | "working" | "ready" | "done" | "failed" | "cancelled";

/** Where a task was asked, in the lecturer's words: the course, then the week and item, then the page. */
export function placeLine(place: TaskPlace): string {
  const steps = [...(place.course ? [place.course] : []), ...place.trail];
  if (place.page && steps[steps.length - 1] !== place.page.title) steps.push(place.page.title);
  if (steps.length === 0) return place.where;
  return place.page || place.trail.length > 0 ? steps.join(" › ") : `${steps.join(" › ")}, ${place.where}`;
}

/** Whether two places are the same page or, with no page, the same week or item of the same course. */
export const samePlace = (a: TaskPlace, b: TaskPlace): boolean => a.courseKey === b.courseKey && a.path === b.path && (a.page?.path ?? null) === (b.page?.path ?? null);

/** What the helper shows of the queue while it holds unfinished work, or `fresh` tasks finished unread (STU-0399); "" for neither. */
export function queueCount(states: readonly TaskState[], fresh = 0): string {
  const count = (state: TaskState) => states.filter((s) => s === state).length;
  const parts = [
    count("working") > 0 ? `${count("working")} working` : "",
    count("waiting") > 0 ? `${count("waiting")} waiting` : "",
    count("ready") > 0 ? `${count("ready")} ready to put in` : "",
    fresh > 0 ? `${fresh} finished` : "",
  ].filter((part) => part !== "");
  return parts.join(", ");
}

/** How a waiting or working task stands, in words (STU-0399). */
export function stateLine(state: TaskState, ahead: number): string {
  if (state === "working") return "Working on it…";
  if (state === "waiting") return ahead === 0 ? "Next in the queue" : `Waiting, ${ahead} ahead of it`;
  if (state === "ready") return "Written. It goes into the page when you open it.";
  if (state === "cancelled") return "Taken out of the queue. Nothing was done.";
  return "";
}

/** What goes into the page, now the lecturer has it open again; or why nothing can (STU-0401, STU-0403, STU-0404). */
export type LaterPut = { ok: true; writing: string; into: WriteInto; changed: boolean } | { ok: false; message: string };

/** The sentence when the words selected at asking are no longer in the page once (STU-0403). */
export const SELECTION_GONE =
  "The words you selected when you asked are no longer in the page as they were, so nothing went in and the page is as you left it. Copy the writing below, or ask again.";

/** Said beside Undo when the page changed between asking and the writing going in (STU-0404). */
export const PAGE_CHANGED = " You changed this page after asking; Undo brings back your version.";

/**
 * The writing for a page asked from `asked`, put into the page as it stands `now`. In place of the words
 * that were selected if they are still in the page exactly once (else nothing, STU-0403); or as the whole
 * page's writing, saying so when the page changed after asking (STU-0404).
 */
export function putLater(asked: PageOnScreen, now: string, markdown: string, into: WriteInto): LaterPut {
  if (into === "page") return { ok: true, writing: markdown, into, changed: now.trim() !== asked.text.trim() };
  const at = now.indexOf(asked.selected);
  if (asked.selected === "" || at === -1 || now.indexOf(asked.selected, at + 1) !== -1) return { ok: false, message: SELECTION_GONE };
  return { ok: true, writing: now.slice(0, at) + markdown + now.slice(at + asked.selected.length), into, changed: now.trim() !== asked.text.trim() };
}

/** The side panel's two lists (STU-0436): work going on, waiting or ready to put in, in the order asked; then the finished, newest first. */
export function panelLists<T extends { id: number; state: TaskState }>(tasks: readonly T[]): { going: T[]; finished: T[] } {
  const active = (task: T) => task.state === "working" || task.state === "waiting" || task.state === "ready";
  return { going: tasks.filter(active), finished: tasks.filter((task) => !active(task)).sort((a, b) => b.id - a.id) };
}
