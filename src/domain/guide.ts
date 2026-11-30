/**
 * The Studio guide (ADR 0072): a Tutors course about Studio, kept in `guide/` and shipped inside Studio as its
 * default course. Pure.
 */

import type { LibraryVisit } from "./library-tutors.ts";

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

/** The first port the guide's build is served on, on this computer only; the next free one up to 8299 after (ADR 0078). */
export const GUIDE_PORT = 8290;
/** How many ports from GUIDE_PORT the guide may take. */
export const GUIDE_PORTS = 10;
/** Where the reader's storage keeps the id the guide was listed under last, so a guide on another port replaces it. */
export const GUIDE_KEY = "studioGuide";

/** The page on the reader inside Studio that lists the guide on Tutors' home page in a browser, then goes on there (STU-0432). */
export const STUDIO_HOME = "/studio-home";

/** Said when this copy of Studio carries no guide built for Tutors (STU-0442). */
export const NO_GUIDE_IN_TUTORS =
  "This copy of Studio carries no guide for Tutors. Install Studio again to get it back, or, in Studio run from source, build it with pnpm bundle guide.";

/** The line under the guide's title on Tutors' home page. */
export const GUIDE_CREDITS = "Built into Studio: how to make, check and publish a Tutors course";

/** The guide's entry on Tutors' home page, served on `port` (STU-0426). Pure. */
export const guideVisit = (port: number): LibraryVisit => ({ id: `127.0.0.1:${port}`, title: GUIDE_NAME, credits: GUIDE_CREDITS });
