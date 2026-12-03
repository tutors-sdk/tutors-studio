import type { MapNode } from "./course-map.ts";
import type { ComposePick } from "./compose.ts";
import { PICKABLE } from "./compose.ts";
import type { LibraryItem } from "./library.ts";

/**
 * Borrowing from the library into a course the lecturer already has (ADR 0070): a whole unit, a week or one item,
 * copied into the folders of the open course. Always a copy, as composing is (ADR 0062).
 */

/** What can be borrowed into a course: what can be composed, and a whole unit too. */
export const borrowable = (item: LibraryItem): boolean => PICKABLE.has(item.kind) || item.kind === "unit";

/** Where a pick goes in the open course: a folder of it, or "" for a new week or unit at the end of the course. */
export interface BorrowPick {
  course: ComposePick["course"];
  item: LibraryItem;
  into: string;
}

/** A place in the open course a pick can go. */
export interface BorrowPlace {
  /** The folder; "" is the end of the course, as a new week or unit. */
  folder: string;
  label: string;
}

/** The end of the course, where a borrowed week or unit is added as a new one. */
export const AT_THE_END = "";

/** The sentence every plan that borrows into a course carries (STU-0333). */
export const BORROW_NOTICE =
  "Studio copies each item into this course's folder. The course gets its own copy: changing it won't change the original, and later changes to the original won't reach this course.";

/**
 * The places in the open course where a pick can go, in the order the course map shows them (STU-0332): a unit is
 * added only at the end of the course; a week at the end, into a unit as its next week, or into a week, which
 * takes its items; an item into a week or the module's own unit. Pure.
 */
export function borrowPlaces(map: MapNode, kind: string): BorrowPlace[] {
  const places: BorrowPlace[] = [];
  if (kind === "unit" || kind === "topic")
    places.push({ folder: AT_THE_END, label: kind === "unit" ? "A new unit at the end of the course" : "A new topic at the end of the course" });
  if (kind === "unit") return places;
  const sides: BorrowPlace[] = [];
  const walk = (node: MapNode, within: string) => {
    for (const child of node.children) {
      if (child.excluded) continue;
      const title = child.title ?? child.name;
      if (child.kind === "unit") {
        if (kind === "topic") places.push({ folder: child.path, label: `${title}, as its next topic` });
        walk(child, title);
      } else if (child.kind === "topic") places.push({ folder: child.path, label: within === "" ? title : `${within}: ${title}` });
      // The module's own unit holds items, not weeks; it comes last.
      else if (child.kind === "side" && kind !== "topic") sides.push({ folder: child.path, label: `${title} (the module's own unit)` });
    }
  };
  walk(map, "");
  return [...places, ...sides];
}

/** Where a pick goes until the lecturer moves it: a week or unit at the end, an item in the first week. Pure. */
export const firstPlace = (places: readonly BorrowPlace[]): string => places[0]?.folder ?? AT_THE_END;

/** What the lecturer has picked in the library: for a new course, or for a course of theirs, each with where it goes. */
export interface Picked {
  picks: ComposePick[];
  borrowed: BorrowPick[];
}

/**
 * The picks made so far, kept when the lecturer chooses another course to add them to (STU-0449): `map` is the
 * course chosen, or null for a new course. Into a course, each pick keeps its place when the course has it, else
 * goes in the first place there is; into a new course, a week goes in as the next week and an item in week 1. A
 * whole unit can't go into a new course, so it stays only while a course is chosen. Pure.
 */
export function repicked(picked: Picked, map: MapNode | null): Picked {
  if (map === null) {
    const picks = [...picked.picks];
    for (const pick of picked.borrowed) {
      if (!PICKABLE.has(pick.item.kind)) continue;
      const weeks = picks.filter((other) => other.item.kind === "topic").map((other) => other.week);
      picks.push({ course: pick.course, item: pick.item, week: pick.item.kind === "topic" ? Math.max(0, ...weeks) + 1 : 1 });
    }
    return { picks, borrowed: [] };
  }
  const placed = (pick: BorrowPick): BorrowPick => {
    const places = borrowPlaces(map, pick.item.kind);
    return places.some((place) => place.folder === pick.into) ? pick : { ...pick, into: firstPlace(places) };
  };
  return { picks: [], borrowed: [...picked.borrowed, ...picked.picks.map((pick) => ({ course: pick.course, item: pick.item, into: AT_THE_END }))].map(placed) };
}
