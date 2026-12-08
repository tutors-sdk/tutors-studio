/**
 * A course's settings in properties.yaml that Tutors reads beyond its title and credits (STU-0535 to STU-0538):
 * the links in the course's top bar, the source link behind Tutors' Edit button, and a few switches. Each is one
 * top-level line; Studio changes only the lines it knows and keeps everything else in the file as it was. Pure.
 */

/** A link Tutors shows in the course's top bar, by the key properties.yaml gives it and the lecturer's name for it. */
export interface CourseLink {
  key: "moodle" | "slack" | "teams" | "zoom" | "youtube" | "podcast" | "github";
  word: string;
  /** The link as a plan names it: "the Moodle page". */
  the: string;
  hint: string;
}

/** The links Tutors shows for a course, in the order Studio asks for them. */
export const COURSE_LINKS: readonly CourseLink[] = [
  { key: "moodle", word: "Moodle page", the: "the Moodle page", hint: "Your college's Moodle, or other learning platform, for this module." },
  { key: "slack", word: "Slack channel", the: "the Slack channel", hint: "" },
  { key: "teams", word: "Teams meeting", the: "the Teams meeting", hint: "" },
  { key: "zoom", word: "Zoom meeting", the: "the Zoom meeting", hint: "" },
  { key: "youtube", word: "YouTube channel", the: "the YouTube channel", hint: "" },
  { key: "podcast", word: "Podcast", the: "the podcast", hint: "" },
  { key: "github", word: "The course's source on GitHub", the: "the course's source on GitHub", hint: "Tutors adds an Edit button that opens each page's source here." },
];

export type LinkKey = CourseLink["key"];

/** The settings Studio shows for a course. A link is "" when the course has none. */
export interface CourseSettings {
  links: Record<LinkKey, string>;
  /** `lightboxpdf: true`: a lecture's slides open over the page, not in a new tab. */
  lightboxPdf: boolean;
  /** `llm`: Tutors publishes the course as text for AI tools; 0 or none for off. */
  llm: number;
  /** `parent`: the course this one belongs to, as Tutors' route "course/<id>"; "" for none. */
  parent: string;
}

/**
 * `llm: 2`: Tutors publishes the course as text and shows students the link to it. Tutors' 1 makes the files but hides
 * the link, so a lecturer who ticks the setting gets 2 (STU-0548).
 */
export const LLM_LINK_SHOWN = 2;

/** The `llm` a course gets when publishing as text is on: what it has already, or the link shown (STU-0548). */
export const llmWhenOn = (now: number): number => (now > 0 ? now : LLM_LINK_SHOWN);

/** Studio's words for a course's settings. */
export const SETTINGS_WORDS = {
  heading: "Links and settings",
  linksLead: "Students see these as buttons at the top of the course.",
  more: "More settings",
  lightbox: "Open lecture slides over the page",
  lightboxHint: "Off, slides open in a new tab.",
  llm: "Publish the course as text for AI tools",
  llmHint: "Tutors adds llms.txt files, so students can give the course to an AI assistant.",
  parent: "The course this one belongs to",
  parentHint: "Its Tutors address or id, such as https://tutors.dev/course/tutors-reference-manual. Tutors links back to it.",
  save: "Save links and settings",
  notALink: (the: string) => `${the[0].toUpperCase()}${the.slice(1)} needs its full web address, starting with https://.`,
  notACourse: (text: string) => `"${text}" isn't a Tutors course. Give its address, such as https://tutors.dev/course/tutors-reference-manual, or its id.`,
  same: "Those are already the course's links and settings.",
} as const;

const unquote = (value: string) => (/^(["']).*\1$/.test(value) ? value.slice(1, -1) : value);
const quoted = (value: string) => (/^[\w .,/:?=&%#@+~-]*$/.test(value) && !/^[-'&@%#]/.test(value) && !/: |#/.test(value) ? value : JSON.stringify(value));

/** A top-level setting's value, unquoted, or null when properties.yaml doesn't set it. */
export function settingOf(yaml: string, key: string): string | null {
  const line = yaml.split(/\r?\n/).find((candidate) => candidate.startsWith(`${key}:`));
  return line === undefined ? null : unquote(line.slice(key.length + 1).trim());
}

/** properties.yaml with one top-level setting written in place, added at the end, or taken out for null. */
export function withSetting(yaml: string, key: string, value: string | null): string {
  const lines = yaml.split("\n");
  const at = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (value === null) return at === -1 ? yaml : lines.filter((_, index) => index !== at).join("\n");
  const line = `${key}: ${quoted(value)}`;
  if (at !== -1) return lines.map((candidate, index) => (index === at ? line : candidate)).join("\n");
  return `${yaml}${yaml === "" || yaml.endsWith("\n") ? "" : "\n"}${line}\n`;
}

/** The course's settings as properties.yaml gives them. */
export function settingsFrom(yaml: string): CourseSettings {
  const links = Object.fromEntries(COURSE_LINKS.map((link) => [link.key, settingOf(yaml, link.key) ?? ""])) as Record<LinkKey, string>;
  const llm = Number(settingOf(yaml, "llm") ?? "0");
  return { links, lightboxPdf: settingOf(yaml, "lightboxpdf") === "true", llm: Number.isFinite(llm) ? llm : 0, parent: settingOf(yaml, "parent") ?? "" };
}

/** A parent course as Tutors' route, from its address, its route or its id; null when it isn't one; "" for none. */
export function parentRoute(text: string): string | null {
  const given = text.trim();
  if (given === "") return "";
  const match = /^(?:https:\/\/[^/\s]+\/)?(?:course\/)?([A-Za-z0-9][\w.-]*)\/?$/.exec(given);
  return match === null ? null : `course/${match[1]}`;
}

/**
 * The lines to change for the settings a lecturer wants, with what each says in the plan, or why they can't be
 * written (STU-0535 to STU-0538). Only what differs from the course now is written.
 */
export function settingsChanges(
  now: CourseSettings,
  wanted: CourseSettings,
): { ok: true; changes: { key: string; value: string | null; said: string }[] } | { ok: false; message: string } {
  const changes: { key: string; value: string | null; said: string }[] = [];
  for (const link of COURSE_LINKS) {
    const address = wanted.links[link.key]?.trim() ?? "";
    if (address === now.links[link.key]) continue;
    if (address !== "" && !/^https:\/\/\S+$/.test(address)) return { ok: false, message: SETTINGS_WORDS.notALink(link.the) };
    changes.push({
      key: link.key,
      value: address === "" ? null : address,
      said: address === "" ? `take off ${link.the}` : `link ${link.the}`,
    });
  }
  if (wanted.lightboxPdf !== now.lightboxPdf)
    changes.push({ key: "lightboxpdf", value: wanted.lightboxPdf ? "true" : null, said: wanted.lightboxPdf ? "open slides over the page" : "open slides in a new tab" });
  if (wanted.llm > 0 !== now.llm > 0)
    changes.push({
      key: "llm",
      value: wanted.llm > 0 ? String(wanted.llm) : null,
      said: wanted.llm > 0 ? "publish it as text for AI tools" : "stop publishing it as text for AI tools",
    });
  const parent = parentRoute(wanted.parent);
  if (parent === null) return { ok: false, message: SETTINGS_WORDS.notACourse(wanted.parent.trim()) };
  if (parent !== now.parent)
    changes.push({
      key: "parent",
      value: parent === "" ? null : parent,
      said: parent === "" ? "say it belongs to no other course" : `say it belongs to ${parent.slice("course/".length)}`,
    });
  return { ok: true, changes };
}
