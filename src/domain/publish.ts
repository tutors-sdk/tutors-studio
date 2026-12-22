import { TUTORS_PROGRAM } from "./bundle.ts";
import { slugify } from "./slug.ts";

/**
 * Where a course goes when the lecturer publishes it: a Tutors reader on this computer (in containers,
 * nothing leaves the machine) or Netlify, where tutors.dev reads it. Pure names and links; the ports do
 * the work.
 */
export type PublishTarget = "this-computer" | "netlify" | "website";

/** The pinned Tutors program's build Studio builds with (tutors-bundle.json, ADR 0085): the same `tutors build` the course's netlify.toml runs. */
export const TUTORS_GENERATOR = `${TUTORS_PROGRAM} build`;

/**
 * The pinned Tutors command line whose `tutors validate --format json` is the last check before a course is
 * saved or put online (feature 14, ADR 0034). Null while the same rules, in Studio, are the whole check; the pinned
 * Tutors program carries `validate` since Tutors 18.0, so turning it on is one change here.
 */
export const TUTORS_VALIDATOR: string | null = null;

/** The folder the generator writes into, inside the course folder (the netlify.toml publish folder). */
export const BUILD_FOLDER = "json";

/** The pinned Tutors program's build of a course as a website of its own, which any browser opens with no reader. */
export const WEBSITE_GENERATOR = `${TUTORS_PROGRAM} website`;

/** The pinned npm Tutors program, which Studio runs with npx where it carries no Tutors tools: `npx --yes tutors@5.4.0 build`. */
export { TUTORS_PROGRAM };

/** The folder the website generator writes into, inside the course folder. */
export const WEBSITE_FOLDER = "html";

/** The folder a course's website is saved as, beside the lecturer's other files: "web-development-website". */
export const websiteFolderFor = (courseName: string) => `${netlifySiteFor(courseName)}-website`;

/** The Netlify site a course publishes to: its folder's name as a Netlify site name (a-z, 0-9, hyphens, at most 63). */
export function netlifySiteFor(courseFolderName: string): string {
  return slugify(courseFolderName).slice(0, 63).replace(/-+$/, "") || "tutors-course";
}

/** True for a name Netlify takes as a site: lower-case letters, digits and single hyphens, not at either end. */
export function isNetlifySiteName(name: string): boolean {
  return name.length > 0 && name.length <= 63 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
}

/**
 * Whether Studio offers to put a course on Netlify (STU-0418). Not yet: until it is ready, every place that would
 * offer Netlify says it is coming soon, and a course is saved on this computer instead. The Netlify code stays,
 * tested, behind this switch.
 */
export const NETLIFY_READY = false;

/** What Studio says wherever Netlify would be offered while it isn't ready (STU-0418). */
export const NETLIFY_COMING_SOON = {
  title: "Put your course online with Netlify",
  badge: "Coming soon",
  about: "For now Studio saves your course on this computer, checked and ready for Tutors.",
} as const;

/** Where students read a course published to a Netlify site. */
export const readerLinkFor = (site: string) => `https://tutors.dev/course/${site}`;

/**
 * What the Check and Publish screens offer (STU-0116): Publish and Save for everyone; the git hand-off and
 * Save as a website only in Advanced mode, where the lecturer keeps the course in git or on another host.
 */
export function publishChoices(advanced: boolean): { publish: true; save: true; website: boolean; handOff: boolean } {
  return { publish: true, save: true, website: advanced, handOff: advanced };
}

/**
 * The one next action on the Check and publish screen, marked in teal (DESIGN.md): fix what is safe
 * first, then hand the course off to git, else go on to publish a course that checks out (STU-0186).
 */
export function checkNext(state: { planOpen: boolean; safe: number; readyToPush: boolean; errors: number; canPublish: boolean }): "fix" | "push" | "publish" | "" {
  if (state.planOpen) return "";
  if (state.safe > 0) return "fix";
  if (state.readyToPush) return "push";
  return state.errors === 0 && state.canPublish ? "publish" : "";
}
