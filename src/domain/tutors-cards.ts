import type { MapNode } from "./course-map.ts";
import { wordsOf } from "./library-search.ts";

/**
 * Tutors cards (ADR 0080, STU-0500 to STU-0512): the courses on catalogue.tutors.dev, their topics, the talks, labs and
 * notes in a topic, and a lab's steps, harvested as
 * cards by the release harness (`harness course harvest`, the `tutors-card-catalogue/1` file), which a lecturer
 * adds to a topic of their own course as a link. A card is a title, a summary, an icon or the address of a picture
 * on the course's own site, and the tutors.dev page it opens. Studio copies nothing else of the course: most
 * Tutors courses name no licence, so the card is the course's own advert and the link is the reuse. Pure.
 */

export const CARDS_SCHEMA = "tutors-card-catalogue/1";

/** Where the harness publishes the harvest each week (its `cards` branch). */
export const TUTORS_CARDS_URL = "https://raw.githubusercontent.com/tutors-sdk/tutors-release-harness/cards/catalogue-cards.json";

export interface CardIcon {
  type: string;
  color?: string;
}

export interface TutorsCard {
  id: string;
  title: string;
  summary: string;
  /** The picture's address on the course's own site; shown from there, never copied (STU-0503). */
  img: string | null;
  icon: CardIcon | null;
  /** The tutors.dev page the card opens. */
  link: string;
}

/** A lab's step: the finest card (harness 1.65.0). */
export type TutorsStepCard = TutorsCard;

/** A talk, lab, note or other thing in a topic with a page of its own on Tutors (harness 1.65.0). */
export interface TutorsItemCard extends TutorsCard {
  /** The Tutors type: "talk", "lab", "note", ... */
  type: string;
  path: string;
  steps: TutorsStepCard[];
}

export interface TutorsTopicCard extends TutorsCard {
  path: string;
  /** Empty in a harvest from before harness 1.65.0. */
  items: TutorsItemCard[];
}

export interface TutorsCourseCard extends TutorsCard {
  credits: string;
  visits: number;
  /** An SPDX identifier the course names, or null: most name none. */
  licence: string | null;
  reuse: "link" | "licensed";
  topics: TutorsTopicCard[];
}

export interface TutorsCards {
  harvestedAt: string;
  courses: TutorsCourseCard[];
}

export type CardsRead = { ok: true; cards: TutorsCards } | { ok: false; problem: string };

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const https = (v: unknown): string | null => (/^https:\/\/\S+$/.test(text(v)) ? text(v) : null);
const onTutors = (v: unknown): string | null =>
  /^https:\/\/tutors\.dev\/(course|topic|talk|lab|note|notebook|quiz|tutorial|whiteboard|paneltalk|video)\/\S+$/.test(text(v)) ? text(v) : null;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function iconOf(v: unknown): CardIcon | null {
  if (!v || typeof v !== "object") return null;
  const { type, color } = v as Record<string, unknown>;
  // An icon set and name, as Iconify writes them ("fluent:book-24"); a colour as hex digits.
  if (!/^[a-z0-9-]+:[a-z0-9-]+$/.test(text(type))) return null;
  return /^#?[0-9a-fA-F]{3,8}$/.test(text(color)) ? { type: text(type), color: text(color).replace(/^#/, "") } : { type: text(type) };
}

function cardOf(v: unknown): TutorsCard | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const link = onTutors(o.link);
  const title = text(o.title).replace(/[\r\n]+/g, " ");
  if (link === null || title === "") return null;
  return { id: text(o.id), title, summary: text(o.summary).replace(/[\r\n]+/g, " "), img: https(o.img), icon: iconOf(o.icon), link };
}

/**
 * The harvest as Studio reads it (STU-0505): every course and topic card with a title and a tutors.dev link, the
 * rest left out; a file that isn't a card catalogue is refused with the reason. Pure.
 */
export function readTutorsCards(json: string): CardsRead {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, problem: "The Tutors cards file isn't JSON." };
  }
  const o = (parsed ?? {}) as Record<string, unknown>;
  if (o.schema !== CARDS_SCHEMA || !Array.isArray(o.courses)) return { ok: false, problem: `The Tutors cards file isn't a card catalogue (${CARDS_SCHEMA}).` };
  const courses: TutorsCourseCard[] = [];
  for (const raw of o.courses) {
    const card = cardOf(raw);
    if (card === null) continue;
    const c = raw as Record<string, unknown>;
    const licence = text(c.licence) || null;
    const topics = list(c.topics).flatMap((t) => {
      const topic = cardOf(t);
      if (topic === null) return [];
      const items = list((t as Record<string, unknown>).items).flatMap((i) => {
        const item = cardOf(i);
        if (item === null) return [];
        const o = i as Record<string, unknown>;
        const steps = list(o.steps).flatMap((s) => {
          const step = cardOf(s);
          return step === null ? [] : [step];
        });
        return [{ ...item, type: text(o.type) || "item", path: text(o.path), steps }];
      });
      return [{ ...topic, path: text((t as Record<string, unknown>).path), items }];
    });
    courses.push({
      ...card,
      credits: text(c.credits),
      visits: typeof c.visits === "number" ? c.visits : 0,
      licence,
      reuse: licence === null ? "link" : "licensed",
      topics,
    });
  }
  return { ok: true, cards: { harvestedAt: text(o.harvestedAt), courses } };
}

/** How big a card is (STU-0510): a whole course, a topic, a talk, lab or note in a topic, or one step of a lab. */
export type CardSize = "course" | "topic" | "item" | "step";

/** The sizes, biggest first, with what the lecturer reads for each. */
export const CARD_SIZES: readonly { size: CardSize; label: string }[] = [
  { size: "course", label: "Courses" },
  { size: "topic", label: "Topics" },
  { size: "item", label: "Talks, labs and notes" },
  { size: "step", label: "Lab steps" },
];

/** One card that can go into a topic: a course's, a topic's, an item's or a lab step's. */
export interface CardEntry {
  card: TutorsCard;
  course: TutorsCourseCard;
  kind: CardSize;
  /** The topic a topic, item or step card comes from. */
  topic?: TutorsTopicCard;
  /** The item an item card is, or the lab a step comes from. */
  item?: TutorsItemCard;
  own: string[];
  around: string[];
}

/** Every course's card, then its topics', items' and lab steps', busiest course first, for searching by name. Pure. */
export function cardIndex(cards: TutorsCards): CardEntry[] {
  return [...cards.courses]
    .sort((a, b) => b.visits - a.visits)
    .flatMap((course): CardEntry[] => {
      const courseWords = [...wordsOf(course.title), ...wordsOf(course.credits)];
      return [
        { card: course, course, kind: "course", own: wordsOf(course.title), around: [...wordsOf(course.credits), ...wordsOf(course.id)] },
        ...course.topics.flatMap((topic): CardEntry[] => [
          { card: topic, course, kind: "topic", own: wordsOf(topic.title), around: courseWords },
          ...topic.items.flatMap((item): CardEntry[] => [
            { card: item, course, kind: "item", topic, item, own: wordsOf(item.title), around: [...wordsOf(typeName(item.type)), ...wordsOf(topic.title), ...courseWords] },
            ...item.steps.map((step): CardEntry => ({
              card: step,
              course,
              kind: "step",
              topic,
              item,
              own: wordsOf(step.title),
              around: [...wordsOf(item.title), ...wordsOf(topic.title), ...courseWords],
            })),
          ]),
        ]),
      ];
    });
}

/** What the lecturer calls a Tutors type: "Lab", "Talk", "Video". Pure. */
export function typeName(type: string): string {
  const names: Record<string, string> = { paneltalk: "Talk", panelvideo: "Video", panelnote: "Note", notebook: "Notebook", whiteboard: "Whiteboard" };
  return names[type] ?? (type === "" ? "Item" : `${type[0].toUpperCase()}${type.slice(1)}`);
}

/** How many cards of each size the harvest holds (STU-0510). Pure. */
export function cardCounts(index: readonly CardEntry[]): Record<CardSize, number> {
  const counts: Record<CardSize, number> = { course: 0, topic: 0, item: 0, step: 0 };
  for (const entry of index) counts[entry.kind] += 1;
  return counts;
}

/** The counts as one line: "349 courses, 2,695 topics, 14,000 talks, labs and notes, and 30,000 lab steps". Pure. */
export function cardCountsLine(counts: Record<CardSize, number>): string {
  const n = (count: number) => count.toLocaleString("en-IE");
  return `${n(counts.course)} courses, ${n(counts.topic)} topics, ${n(counts.item)} talks, labs and notes, and ${n(counts.step)} lab steps`;
}

/** Among cards named alike, the bigger first. */
const BIGGER: Record<CardSize, number> = { course: 3, topic: 2, item: 1, step: 0 };

/** How many cards a search shows at most. */
export const MOST_CARDS = 25;

/**
 * The cards whose names hold every word typed, each word the start of a word of the card's title or its course
 * (STU-0501): titles that start with what was typed first, then bigger cards, then busier courses; with a size
 * chosen, only cards of that size (STU-0510). Pure.
 */
export function findCards(index: readonly CardEntry[], typed: string, most = MOST_CARDS, size: CardSize | null = null): CardEntry[] {
  const words = wordsOf(typed);
  if (words.length === 0) return [];
  const starts = (names: readonly string[], word: string) => names.some((name) => name.startsWith(word));
  return index
    .flatMap((entry, at) => {
      if (size !== null && entry.kind !== size) return [];
      if (!words.every((word) => starts(entry.own, word) || starts(entry.around, word))) return [];
      const leads = entry.own.join(" ").startsWith(words.join(" ")) ? 1 : 0;
      const own = words.filter((word) => starts(entry.own, word)).length;
      return [{ entry, at, score: leads * 100 + own * 10 + BIGGER[entry.kind] }];
    })
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, most)
    .map((found) => found.entry);
}

/**
 * A card as the search lists it: "Course: Web Development 2", "Topic: Node, from Web Development 2", "Lab: Lab 1,
 * from Node in Web Development 2" or "Lab step: Setup, from Lab 1 in Web Development 2". Pure.
 */
export function cardLine(entry: CardEntry): string {
  if (entry.kind === "course") return `Course: ${entry.card.title}`;
  if (entry.kind === "topic") return `Topic: ${entry.card.title}, from ${entry.course.title}`;
  if (entry.kind === "item") return `${typeName(entry.item!.type)}: ${entry.card.title}, from ${entry.topic!.title} in ${entry.course.title}`;
  return `Lab step: ${entry.card.title}, from ${entry.item!.title} in ${entry.course.title}`;
}

/** Where a card comes from, under its title: "Course by SETU", "Topic from Web Development 2", "Lab in Node". Pure. */
export function cardWhere(entry: CardEntry): string {
  if (entry.kind === "course") return `Course${entry.course.credits ? ` by ${entry.course.credits}` : ""}`;
  if (entry.kind === "topic") return `Topic from ${entry.course.title}`;
  if (entry.kind === "item") return `${typeName(entry.item!.type)} in ${entry.topic!.title}, ${entry.course.title}`;
  return `Lab step in ${entry.item!.title}, ${entry.course.title}`;
}

/** What may be done with a card's course (STU-0503): link only, or the licence it names. Pure. */
export const reuseLine = (course: TutorsCourseCard): string => (course.licence === null ? "Link only: the course names no licence" : `Licence ${course.licence}`);

/** What the card search says under the box (STU-0501). Pure. */
export function cardsCount(found: number, typed: string, most = MOST_CARDS): string {
  if (found === 0) return `No Tutors card is called "${typed.trim()}". Try fewer or shorter words.`;
  if (found >= most) return `The first ${most} cards. Add a word to narrow them.`;
  return `${found} card${found === 1 ? "" : "s"}.`;
}

/**
 * The link a card becomes in a topic (STU-0502, STU-0503): a web item whose card page holds the card's icon, title
 * and one-line summary (crediting the course a topic comes from), and whose address is the card's tutors.dev page.
 * Nothing of the course is copied: no picture, no writing past the summary. Pure.
 */
export function cardLinkFiles(entry: CardEntry): { path: string; content: string }[] {
  const { card, course, kind } = entry;
  const icon = card.icon ?? (kind === "course" ? course.icon : kind === "step" ? (entry.item?.icon ?? null) : null);
  const front = icon === null ? "" : `---\nicon:\n  type: ${icon.type}\n${icon.color ? `  color: ${icon.color}\n` : ""}---\n\n`;
  const from =
    kind === "course"
      ? `A Tutors course${course.credits ? ` by ${course.credits}` : ""}.`
      : kind === "topic"
        ? `From ${course.title} on Tutors.`
        : kind === "item"
          ? `A ${typeName(entry.item!.type).toLowerCase()} from ${entry.topic!.title} in ${course.title} on Tutors.`
          : `A step of ${entry.item!.title} in ${course.title} on Tutors.`;
  const summary = card.summary === "" ? from : `${card.summary.replace(/\s*[.!?]?$/, (end) => end.trim() || ".")} ${from}`;
  return [
    { path: "web.md", content: `${front}# ${card.title}\n\n${summary}\n` },
    { path: "weburl", content: `${card.link}\n` },
  ];
}

/** The topics of a course a card can go into (STU-0507): every topic students will see, in course order, by title. Pure. */
export function cardTopics(map: MapNode): { path: string; title: string }[] {
  const out: { path: string; title: string }[] = [];
  const visit = (node: MapNode) => {
    if (node.excluded) return;
    if (node.kind === "topic") out.push({ path: node.path, title: node.title ?? node.name });
    else node.children.forEach(visit);
  };
  map.children.forEach(visit);
  return out;
}
