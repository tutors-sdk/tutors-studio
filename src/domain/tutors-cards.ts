import type { MapNode } from "./course-map.ts";
import { wordsOf } from "./library-search.ts";

/**
 * Tutors cards (ADR 0080, ADR 0081, STU-0500 to STU-0519): the courses on catalogue.tutors.dev, their topics, the talks, labs and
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
  /** The picture's address on the course's own site, which the card is shown with. */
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

/** What the card search says under the box (STU-0501). Pure. */
export function cardsCount(found: number, typed: string, most = MOST_CARDS): string {
  if (found === 0) return `No Tutors card is called "${typed.trim()}". Try fewer or shorter words.`;
  if (found >= most) return `The first ${most} cards. Add a word to narrow them.`;
  return `${found} card${found === 1 ? "" : "s"}.`;
}

/** The topics of a course a card can go into (STU-0513): every topic students will see, in course order, by title. Pure. */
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

/** A Tutors card picked for the open course, and the topic it is going to (STU-0513). */
export interface CardPick {
  entry: CardEntry;
  /** The topic's folder. */
  topic: string;
}

/** The same card, whichever search found it. Pure. */
export const sameCard = (a: CardEntry, b: CardEntry): boolean => a.card.link === b.card.link;

/**
 * A card pressed in Your library (STU-0514): put among the picks, going to the first topic, or taken out again when it
 * was already picked. Nothing changes in the course. Pure.
 */
export function pickCard(picks: readonly CardPick[], entry: CardEntry, topics: readonly { path: string }[]): CardPick[] {
  if (picks.some((pick) => sameCard(pick.entry, entry))) return picks.filter((pick) => !sameCard(pick.entry, entry));
  return topics.length === 0 ? [...picks] : [...picks, { entry, topic: topics[0].path }];
}

/**
 * The picks under the topic each is going to, in course order, as the panel on the left shows them (STU-0513): only
 * topics with picks, and a pick whose topic is gone goes to the first topic. Pure.
 */
export function picksByTopic(topics: readonly { path: string; title: string }[], picks: readonly CardPick[]): { path: string; title: string; picks: CardPick[] }[] {
  if (topics.length === 0) return [];
  const known = new Set(topics.map((topic) => topic.path));
  const placed = picks.map((pick) => (known.has(pick.topic) ? pick : { ...pick, topic: topics[0].path }));
  return topics.map((topic) => ({ ...topic, picks: placed.filter((pick) => pick.topic === topic.path) })).filter((topic) => topic.picks.length > 0);
}

/** What adding the picks did (STU-0515): "Added 3 cards to Mobile: 2 in Week 1 and 1 in Week 2." Pure. */
export function picksAddedLine(course: string, added: readonly { title: string }[]): string {
  const counts = new Map<string, number>();
  for (const topic of added) counts.set(topic.title, (counts.get(topic.title) ?? 0) + 1);
  const where = [...counts].map(([title, n]) => `${n} in ${title}`);
  const list = where.length > 1 ? `${where.slice(0, -1).join(", ")} and ${where.at(-1)}` : where[0];
  return `Added ${added.length} card${added.length === 1 ? "" : "s"} to ${course}: ${list}.`;
}

export const CONTENT_SCHEMA = "tutors-card-content/1";

/**
 * A course's content as the harvest carries it (harness 1.66.0, STU-0517): its writing as the source files a lecturer
 * writes, by path in the course's folder, and the paths of the pictures, PDFs and archives its site serves from
 * `origin`, which Studio downloads when a card is added.
 */
export interface CardContent {
  id: string;
  origin: string;
  files: Record<string, string>;
  assets: string[];
}

const safePath = (path: string) => path !== "" && !path.split("/").some((part) => part === "" || part === "." || part === "..") && !/[\\:]/.test(path);

/** A course's content file as Studio reads it, or the reason it can't. Pure. */
export function readCardContent(json: string): { ok: true; content: CardContent } | { ok: false; problem: string } {
  let o: Record<string, unknown>;
  try {
    o = (JSON.parse(json) ?? {}) as Record<string, unknown>;
  } catch {
    return { ok: false, problem: "The card's content isn't JSON." };
  }
  if (o.schema !== CONTENT_SCHEMA || typeof o.files !== "object" || o.files === null) return { ok: false, problem: `The card's content isn't ${CONTENT_SCHEMA}.` };
  const origin = text(o.origin);
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin)) return { ok: false, problem: "The card's content names no site to download its files from." };
  const files: Record<string, string> = {};
  for (const [path, content] of Object.entries(o.files as Record<string, unknown>)) if (safePath(path) && typeof content === "string") files[path] = content;
  const assets = list(o.assets).flatMap((path) => (typeof path === "string" && safePath(path) && !(path in files) ? [path] : []));
  return { ok: true, content: { id: text(o.id), origin, files, assets } };
}

/**
 * What adding a card copies (STU-0516): the folder it comes from in its course, the Tutors kind and title it goes in
 * as, and its files and assets by their path inside that folder. A topic brings its talks, labs and notes; a talk, lab
 * or note itself; a lab step a lab of its own holding that step and the pictures and files it names. A whole course is
 * too big to add as one card, so it is null: its topics are picked instead. Pure.
 */
export interface CardCopy {
  /** The folder the card comes from in its course, which its assets are downloaded under. */
  from: string;
  /** The folder it is copied as: the same, or for a lab step the lab's with the step's name. */
  folder: string;
  kind: string;
  title: string;
  files: Record<string, string>;
  assets: string[];
}

const under = (root: string, path: string) => (path.startsWith(`${root}/`) ? path.slice(root.length + 1) : null);

export function cardCopy(content: CardContent, entry: CardEntry): CardCopy | null {
  if (entry.kind === "course") return null;
  const root = entry.kind === "topic" ? (entry.card as TutorsTopicCard).path : entry.item!.path;
  const pick = <T>(paths: Iterable<[string, T]>) => [...paths].flatMap(([path, value]) => (under(root, path) === null ? [] : [[under(root, path)!, value] as const]));
  const files = Object.fromEntries(pick(Object.entries(content.files)));
  const assets = pick(content.assets.map((path) => [path, path] as [string, string])).map(([inside]) => inside);
  if (entry.kind === "topic") return { from: root, folder: root, kind: "topic", title: entry.card.title, files, assets };
  if (entry.kind === "item") return { from: root, folder: root, kind: entry.item!.type, title: entry.card.title, files, assets };
  // A lab step: the step's own chapter file, as the lab's first step, and the files of the lab it names.
  const step = Object.keys(files).find((path) => !path.includes("/") && new RegExp(`^\\d+\\.${escapeRegExp(entry.card.id)}\\.md$`).test(path));
  if (step === undefined) return { from: root, folder: `${root}-${entry.card.id}`, kind: "lab", title: entry.card.title, files: {}, assets: [] };
  const writing = files[step];
  const named = assets.filter((path) => writing.includes(path) || writing.includes(encodeURI(path)));
  return { from: root, folder: `${root}-${entry.card.id}`, kind: "lab", title: entry.card.title, files: { [`01.${entry.card.id}.md`]: writing }, assets: named };
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
