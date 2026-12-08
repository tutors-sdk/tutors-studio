import type { DroppedFile } from "./material.ts";

/** Entries a zip tool adds that are no part of the course: macOS's resource forks and folder settings. */
const isZipClutter = (path: string) => path.startsWith("__MACOSX/") || /(^|\/)\.DS_Store$/.test(path) || /(^|\/)Thumbs\.db$/.test(path);

/**
 * The Tutors course a zip holds (STU-0560), as tutors.dev/create downloads one: course.md at its top, or in the one
 * folder everything is in. The course's files with paths from its own root, and the folder's name ("" when the
 * course is at the top); null when the zip holds no Tutors course. Pure.
 */
export function courseInZip(entries: readonly DroppedFile[]): { top: string; files: DroppedFile[] } | null {
  const kept = entries.filter((entry) => !isZipClutter(entry.path) && !entry.path.endsWith("/"));
  if (kept.some((entry) => entry.path === "course.md")) return { top: "", files: kept };
  const tops = new Set(kept.map((entry) => (entry.path.includes("/") ? entry.path.slice(0, entry.path.indexOf("/")) : "")));
  if (tops.size !== 1 || tops.has("")) return null;
  const [top] = tops;
  if (!kept.some((entry) => entry.path === `${top}/course.md`)) return null;
  return { top, files: kept.map((entry) => ({ path: entry.path.slice(top.length + 1), bytes: entry.bytes })) };
}
