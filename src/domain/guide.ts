/**
 * The Studio guide (ADR 0072): a Tutors course about Studio, kept in `guide/` and shipped inside Studio as its
 * default course. Pure.
 */

/** The folder the guide is made in, inside the folder the lecturer picks. */
export const GUIDE_FOLDER = "tutors-studio-guide";

/** The guide's name, as the start screen and the plan say it. */
export const GUIDE_NAME = "Tutors Studio guide";

/** What Studio says as the guide opens (STU-0357). */
export const GUIDE_NOTICE = "This is the Studio guide, a Tutors course about Studio. Change anything in it to see what happens: your own courses are separate.";

/** The start of the note that marks a video still to be recorded, on any page of the guide. */
export const VIDEO_TO_COME = "🎬 **Video to come";

/** The folders the Tutors tools build into, which are never part of the guide Studio ships. */
const BUILT = new Set(["json", "html"]);

/** Whether a file under `guide/` is part of the course Studio ships: not built output, nothing hidden. */
export function inGuide(path: string): boolean {
  const parts = path.split("/");
  return path !== "" && !BUILT.has(parts[0]) && parts.every((part) => part !== "" && !part.startsWith("."));
}
