import { toBase64 } from "./plan.ts";

/**
 * A course's details and its cards' pictures, as Tutors reads them (STU-0104 to STU-0108): the title is the
 * first line of course.md, the credits a line in properties.yaml, the dates calendar.yaml, and a card shows
 * the first picture in its folder unless an icon is set, which Tutors shows instead.
 */

export interface CourseDetails {
  title: string;
  /** Who the course is by, shown under its title. Empty for none. */
  credits: string;
  /** The Monday teaching starts, YYYY-MM-DD, or null for a course with no calendar. */
  start: string | null;
  /** The weeks a calendar would date: one per topic in the course. */
  weeks: number;
}

/**
 * What a card shows: a picture in its folder, an icon set in its settings, or the kind's usual icon. A picture carries
 * the image to draw when Studio read it (STU-0492), and an icon its Iconify name when its settings give one.
 */
export type CardPicture = { kind: "picture"; name: string; image?: string } | { kind: "icon"; icon?: string; colour?: string } | { kind: "usual" };

/** The largest picture Studio draws on a card in the course map; a larger one is named, not drawn. */
export const DRAWN_PICTURE_BYTES = 2_000_000;

/** A picture's bytes as an image the screen can draw. */
export function pictureImage(name: string, bytes: Uint8Array): string {
  const extension = extensionOf(name);
  const type = extension === "svg" ? "image/svg+xml" : extension === "jpg" ? "image/jpeg" : `image/${extension}`;
  return `data:${type};base64,${toBase64(bytes)}`;
}

/** The Iconify name under a card's `icon:` setting ("fluent-color:code-24"), or null when it gives none. */
export function iconNameOf(yaml: string): string | null {
  const lines = yaml.split(/\r?\n/);
  const at = lines.findIndex((line) => /^icon:/.test(line));
  if (at === -1) return null;
  for (const line of lines.slice(at + 1)) {
    if (!/^\s+\S/.test(line)) break;
    const type = /^\s+type:\s*["']?([^"'\s]+)["']?\s*$/.exec(line);
    if (type) return type[1];
  }
  return null;
}

/** The colour under a card's `icon:` setting ("#00979b", "red"), or null when it gives none. A bare hex, as tutors-starter writes, reads with its #. */
export function iconColourOf(yaml: string): string | null {
  const lines = yaml.split(/\r?\n/);
  const at = lines.findIndex((line) => /^icon:/.test(line));
  if (at === -1) return null;
  for (const line of lines.slice(at + 1)) {
    if (!/^\s+\S/.test(line)) break;
    const colour = /^\s+colou?r:\s*["']?([^"'\s]+)["']?\s*$/.exec(line);
    if (colour) return colourText(colour[1]) ?? colour[1];
  }
  return null;
}

/** An Iconify name: a set and an icon, such as "mdi:beehive-outline" (STU-0531). */
export const isIconName = (name: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*:[a-z0-9]+(-[a-z0-9]+)*$/.test(name);

/** Studio's words for a card's icon by name and colour (STU-0531 to STU-0533). */
export const ICON_WORDS = {
  byName: "Or an icon's Iconify name",
  byNameHint: "Any icon from icones.js.org, written as set:name, such as mdi:beehive-outline.",
  use: "Use this icon",
  colour: "Colour it",
  colourHint: "A colour shows on one-colour icons, such as mdi or heroicons. Fluent Color icons keep their own.",
  notAName: (name: string) => `"${name}" isn't an Iconify name. Write the set and the icon with a colon between them, such as mdi:beehive-outline, as icones.js.org shows it.`,
  notAColour: (text: string) => `"${text}" isn't a colour Tutors can draw. Give a hex colour, such as #00979b, or a colour's name, such as teal.`,
} as const;

/** Tutors shows a course's icon only when it has a colour; this one keeps the icon's own colours (STU-0534). */
export const COURSE_ICON_COLOUR = "currentColor";

/**
 * A colour as Tutors draws an icon in it, or null when it isn't one (STU-0532): "#00979b" from "00979b",
 * "#00979B" or "#0a7"; a colour's name, such as "red", as given; "" for no colour at all.
 */
export function colourText(text: string): string | null {
  const given = text.trim();
  if (given === "") return "";
  const hex = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(given);
  if (hex) return `#${hex[1].toLowerCase()}`;
  return /^[a-zA-Z]{3,20}$/.test(given) ? given.toLowerCase() : null;
}

/** The kinds of file a card can show as its picture. */
export const PICTURE_TYPES = ["png", "jpg", "jpeg", "gif", "svg"] as const;

const extensionOf = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "");

export const isPicture = (name: string): boolean => (PICTURE_TYPES as readonly string[]).includes(extensionOf(name));

/** A picture's name as it is kept in the course: lower case, words joined by hyphens, its kind kept. */
export function pictureName(name: string): string {
  const base = name.slice(name.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  const stem =
    base
      .slice(0, dot)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "picture";
  return `${stem}.${extensionOf(base)}`;
}

/** The sentence for a file a card can't show. */
export const notAPicture = (name: string) =>
  `"${name.slice(name.lastIndexOf("/") + 1)}" is not a picture a card can show. Choose a ${PICTURE_TYPES.slice(0, -1)
    .map((type) => type.toUpperCase())
    .join(", ")} or ${PICTURE_TYPES.at(-1)!.toUpperCase()} file.`;

/** The credits line of properties.yaml, or "" when there is none (a commented example counts as none). */
export function creditsOf(yaml: string): string {
  const line = yaml.split("\n").find((candidate) => /^credits:/.test(candidate));
  return line === undefined ? "" : unquote(line.slice("credits:".length).trim());
}

const unquote = (value: string) => (/^(["']).*\1$/.test(value) ? value.slice(1, -1) : value);
const quoted = (value: string) => (/^[\w .,'()&-]*$/.test(value) && !/^[-'&]/.test(value) ? value : JSON.stringify(value));

/** properties.yaml with its credits set (replacing the line, or a commented example of it, or added at the end), or taken out when empty. */
export function withCredits(yaml: string, credits: string): string {
  const clean = credits.replace(/\s+/g, " ").trim();
  const lines = yaml.split("\n");
  const at = lines.findIndex((line) => /^credits:/.test(line));
  if (clean === "") return at === -1 ? yaml : lines.filter((_, index) => index !== at).join("\n");
  const line = `credits: ${quoted(clean)}`;
  if (at !== -1) return lines.map((candidate, index) => (index === at ? line : candidate)).join("\n");
  const example = lines.findIndex((candidate) => /^#\s*credits:/.test(candidate));
  if (example !== -1) return lines.map((candidate, index) => (index === example ? line : candidate)).join("\n");
  return `${yaml}${yaml === "" || yaml.endsWith("\n") ? "" : "\n"}${line}\n`;
}

/** The first date a calendar.yaml gives, which is when teaching starts; null for none. */
export function startOf(calendar: string): string | null {
  return /^\s*-\s*date:\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(calendar)?.[1] ?? null;
}

/** True for a real date written YYYY-MM-DD. */
export function isDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match === null) return false;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).toISOString().slice(0, 10) === text;
}

/** YAML with a top-level `icon:` entry, and everything indented under it, taken out. */
export function withoutIcon(yaml: string): string {
  const lines = yaml.split("\n");
  const kept: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (/^icon:/.test(line)) {
      skipping = true;
      continue;
    }
    if (skipping && /^\s+\S/.test(line)) continue;
    skipping = false;
    kept.push(line);
  }
  return kept.join("\n");
}

export const hasIcon = (yaml: string): boolean => /^icon:/m.test(yaml);

/** Front matter between --- lines, which may carry trailing spaces as Tutors allows (tutors-starter's do) (STU-0547). */
const FRONT = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** A page's front matter (the YAML between its opening --- lines), or "" for none. */
export const frontMatterOf = (markdown: string): string => FRONT.exec(markdown)?.[1] ?? "";

/** A page with the icon taken out of its front matter; front matter left empty goes too. */
export function pageWithoutIcon(markdown: string): string {
  const match = FRONT.exec(markdown);
  if (match === null) return markdown;
  const rest = markdown.slice(match[0].length);
  const front = withoutIcon(match[1]).trim();
  return front === "" ? rest.replace(/^\r?\n/, "") : `---\n${front}\n---\n${rest}`;
}

/** An icon's setting: its name, and its colour when it has one. */
const iconSetting = (icon: string, colour: string) => `icon:\n  type: "${icon}"${colour === "" ? "" : `\n  color: "${colour}"`}`;

/**
 * properties.yaml with the course's icon set to `icon`, in place of any icon it had (STU-0493). Tutors reads a
 * course's icon only with a colour, so one with none keeps its own colours (STU-0534).
 */
export const yamlWithIcon = (yaml: string, icon: string, colour = ""): string =>
  `${iconSetting(icon, colour === "" ? COURSE_ICON_COLOUR : colour)}\n${withoutIcon(yaml).replace(/^\n+/, "\n")}`;

/** A card's page with its icon set to `icon`, in `colour` when given, kept with any other settings it has (STU-0493, STU-0532). */
export function pageWithIcon(markdown: string, icon: string, colour = ""): string {
  const match = FRONT.exec(markdown);
  const setting = iconSetting(icon, colour);
  if (match === null) return `---\n${setting}\n---\n\n${markdown}`;
  const front = withoutIcon(match[1]).trim();
  return `---\n${setting}${front === "" ? "" : `\n${front}`}\n---\n${markdown.slice(match[0].length)}`;
}
