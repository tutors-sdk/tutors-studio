/**
 * Card pages: the .md file of a week, unit, side, talk, web link, GitHub link or archive. Tutors reads such a
 * file only for its card: the first line is the card's title and the line under it the card's summary,
 * and nothing after that is shown anywhere (the generator's getMarkdown). Studio edits one as a card, not as a
 * page, and can move the writing after the summary into a note students can read. Pure.
 */
import { splitSettings } from "./plain-writing.ts";

/** The kinds whose .md file Tutors shows only as a card (STU-0470). Not the course: the reader's course information shows course.md whole. */
export const CARD_KINDS: readonly string[] = ["topic", "unit", "side", "talk", "paneltalk", "web", "github", "archive"];

/** The kinds that can hold a note, so writing on their card can move into one beside it (STU-0472). */
export const NOTE_HOLDERS: readonly string[] = ["topic", "unit", "side"];

export const isCardKind = (kind: string | null | undefined): boolean => kind !== null && kind !== undefined && CARD_KINDS.includes(kind);

/** A card page as Tutors reads it, and the writing on it that students never see. */
export interface CardPage {
  /** The kind of the folder the card is for: "topic" for a week. */
  kind: string;
  /** The settings between --- lines at the top (the card's icon), kept as they are; "" when there are none. */
  settings: string;
  title: string;
  /** The line under the title, which the card shows; "" when there is none. */
  summary: string;
  /** Everything after the summary line, which Tutors shows nowhere; "" when there is nothing. */
  rest: string;
}

const lines = (text: string) => text.replace(/\r\n?/g, "\n").split("\n");
const withoutHashes = (line: string) => line.replace(/^#+/, "").trim();

/** Reads a card page the way the generator does: title on the first line, summary on the next line with words. */
export function readCard(markdown: string, kind: string): CardPage {
  const { settings, writing } = splitSettings(markdown);
  const all = lines(writing);
  const first = all.findIndex((line) => line.trim() !== "");
  if (first === -1) return { kind, settings, title: "", summary: "", rest: "" };
  const after = all.slice(first + 1);
  const next = after.findIndex((line) => line.trim() !== "");
  if (next === -1) return { kind, settings, title: withoutHashes(all[first]), summary: "", rest: "" };
  return {
    kind,
    settings,
    title: withoutHashes(all[first]),
    summary: after[next].trim(),
    rest: after
      .slice(next + 1)
      .join("\n")
      .trim(),
  };
}

/** The card page saved: its settings as they were, the title, the summary under it, and any writing kept below. */
export function writeCard(card: Pick<CardPage, "settings" | "title" | "summary">, kept = ""): string {
  const summary = card.summary.trim() === "" ? "" : `\n${card.summary.trim()}\n`;
  const rest = kept.trim() === "" ? "" : `\n${kept.trim()}\n`;
  return `${card.settings}# ${card.title.trim()}\n${summary}${rest}`;
}

/** A relative link or picture written beside the card, pointed at the same file from a folder one level down. */
const outOfFolder = (rest: string) => rest.replace(/(\]\()(?!https?:|mailto:|#|\/|[a-z]+:)([^)\s]+)/gi, (_, open: string, target: string) => `${open}../${target}`);

/**
 * The note that takes a card's other writing (STU-0473): titled by the writing's own heading when it starts with
 * one, else by the card's title, with relative links and pictures still finding their files.
 */
export function noteFromRest(cardTitle: string, rest: string): string {
  const [first, ...others] = lines(rest.trim());
  const heading = /^#{1,6}\s+(.+)$/.exec(first);
  const title = heading ? heading[1].trim() : cardTitle.trim();
  const body = (heading ? others.join("\n") : rest).trim();
  return `# ${title}\n${body === "" ? "" : `\n${outOfFolder(body)}\n`}`;
}

/** What the card editor calls the kind's card: "the week's card". */
export const cardWord = (kind: string): string =>
  kind === "topic" ? "topic" : kind === "paneltalk" ? "panel talk" : kind === "github" ? "GitHub link" : kind === "web" ? "web link" : kind;

/** What the card editor says (Studio's own words about its editor, not a finding). */
export const cardWords = {
  hint: (kind: string) =>
    `Students see this as the ${cardWord(kind)}'s card: its title and the line under it. ${NOTE_HOLDERS.includes(kind) ? `For a page they read, add a note to this ${cardWord(kind)}.` : ""}`.trim(),
  restHeading: "More writing on this card",
  restHidden: "Students don't see this writing: Tutors shows only the card's title and the line under it.",
  move: (kind: string) => `Move it into a new note in this ${cardWord(kind)}, so students can read it`,
  keep: "It stays in the file as it is.",
} as const;
