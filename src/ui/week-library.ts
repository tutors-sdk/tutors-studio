import { libraryProgressLine } from "../domain/library.ts";
import type { MapNode } from "../domain/course-map.ts";
import type { Plan } from "../domain/plan.ts";
import type { LibraryInto, LibraryScreen, OpenedCourse } from "./app-props.ts";
import type { CourseSession } from "./course-session.svelte.ts";
import type { ComponentProps } from "svelte";
import type Library from "./components/Library.svelte";

type LibraryProps = ComponentProps<typeof Library>;
import type { WeekLibrary } from "./components/node-detail-props.ts";

/** The library searched by name from a week of the open course (STU-0445); absent without a library or a way to borrow. */
export const weekLibraryOf = (library: LibraryScreen | undefined, course: OpenedCourse | null, session: CourseSession | null): WeekLibrary | undefined =>
  library && course?.borrow && session
    ? {
        folders: () => library.shelf.folders(),
        remembered: async () => (await library.shelf.remembered())?.library ?? null,
        look: (progress) => library.shelf.search({ progress: (next) => progress(libraryProgressLine(next)) }),
        plan: course.borrow,
        apply: (plan) => session.apply(plan),
        // The Tutors cards (ADR 0080), offered on a topic of a course that can take them.
        ...(library.tutorsCards && course.cards ? { cards: { read: library.tutorsCards, plan: course.cards } } : {}),
      }
    : undefined;

/**
 * What the library screen adds picks to: the open course, which picks are copied into (ADR 0070), and every course
 * the lecturer can choose instead, with the open one first when it isn't in their list (STU-0449).
 */
export function libraryTargets(open: {
  course: OpenedCourse | null;
  session: CourseSession | null;
  view: { map: MapNode } | null;
  courses: { path: string; name: string }[];
  /** Opens the course chosen, or closes the open one for a new course (null). */
  choose: (path: string | null) => void | Promise<void>;
}): { into?: LibraryInto; courses: NonNullable<LibraryProps["courses"]> } {
  const { course, session, view, courses, choose } = open;
  const into =
    course?.borrow && session && view
      ? { name: view.map.title ?? course.name, map: view.map, plan: course.borrow, accept: (plan: Plan) => session.apply(plan), ...(course.cards ? { cards: course.cards } : {}) }
      : undefined;
  return { into, courses: { list: courses, open: course && { path: course.key, name: view?.map.title ?? course.name }, choose } };
}

/**
 * What Add picks to offers (STU-0449, STU-0468): a new course, then every course on the lecturer's list, with the open
 * one first when it isn't on it, and which is chosen: the open course, or a new course ("") with none open.
 */
export function addPicksTo(courses: LibraryProps["courses"], into: boolean): { options: { value: string; label: string }[]; chosen: string } {
  if (courses === undefined) return { options: [], chosen: "" };
  const { list, open } = courses;
  const listed = open === null || list.some((course) => course.path === open.path) ? list : [open, ...list];
  return {
    options: [{ value: "", label: "A new course" }, ...listed.map((course) => ({ value: course.path, label: course.name }))],
    chosen: into && open ? open.path : "",
  };
}
