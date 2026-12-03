/**
 * The starter wizard (ADR 0079): the first way a new lecturer makes a course, modelled on tutors-sdk's
 * tutors-starter. A course is a row of topics at the top level (no weeks, no units), each topic a few cards
 * of the three things a lecturer starts with: slides as a PDF, a lab sheet as a PDF, and a link. Every card can
 * show a picture or an icon from the start, as the reader shows it. Pure: the words, the checks and the files.
 */
import type { DroppedFile } from "./material.ts";
import { isPicture, pictureName, PICTURE_TYPES, withoutIcon } from "./course-details.ts";
import { toBase64 } from "./plan.ts";
import { slugify } from "./slug.ts";
import { ICON_DATA, type IconData } from "./icon-data.ts";

/** What a card shows: a picture the lecturer chose, an icon from the picker, or the usual icon for its kind. */
export type CardLook = { kind: "picture"; file: DroppedFile } | { kind: "icon"; icon: string } | { kind: "usual" };

/** The three things a topic starts with (STU-0482, STU-0484, STU-0485). */
export type StarterKind = "slides" | "lab-sheet" | "link";
export const STARTER_KINDS: readonly StarterKind[] = ["slides", "lab-sheet", "link"];

export interface StarterItem {
  kind: StarterKind;
  title: string;
  /** The line under the title on the card; "" for none. */
  summary: string;
  look: CardLook;
  /** The PDF of slides or a lab sheet; null until the lecturer adds it. */
  pdf: DroppedFile | null;
  /** A link's web address. */
  url: string;
}

export interface StarterTopic {
  title: string;
  summary: string;
  look: CardLook;
  items: StarterItem[];
}

export interface StarterCourse {
  /** The course's own card, on the Tutors home page. */
  look: CardLook;
  topics: StarterTopic[];
}

export const MAX_TOPICS = 30;
export const MAX_ITEMS = 12;

/** The wizard's words, kept here so the screen and the checks say the same thing. Topics, never weeks (STU-0490). */
export const STARTER = {
  title: "Start a course",
  lead: "A few steps to a course students can open: name it, add its topics, then put your slides and lab sheets in each topic. You can change everything later.",
  steps: ["Your course", "Topics", "What's in each topic", "Check and create"],
  course: {
    heading: "What is your course called?",
    name: "Course name",
    lecturer: "Who teaches it",
    look: "The course's card",
  },
  topics: {
    heading: "What are the course's topics?",
    line: "A topic is one subject students work through. Teach several side by side, or keep one running all term: Tutors shows them all, as cards, in this order.",
    add: "Add a topic",
    remove: "Remove this topic",
    title: "Topic title",
    summary: "One line on its card",
  },
  items: {
    heading: "What's in each topic?",
    line: "Start with your slides and lab sheets as PDFs, and links to anything on the web. Each becomes a card students open in the topic.",
    remove: "Remove",
    title: "Title",
    summary: "One line about it",
    url: "Web address",
    addPdf: "Add the PDF",
    changePdf: "Change the PDF",
    noPdf: "No PDF yet: you can add it later.",
  },
  look: {
    picture: "Choose a picture",
    icon: "Choose an icon",
    usual: "Use the usual icon",
    search: "Find an icon",
    none: "No icons match. Try another word, such as book, code or people.",
  },
  check: {
    heading: "Check and create",
    line: "This is how Tutors will show your course. Create it, and Studio makes these folders and files in your home folder.",
  },
  back: "Back",
  next: "Next",
  create: "Create course",
  creating: "Creating…",
  more: "More ways to start a course",
  simple: "Start a simple course instead",
  created: (name: string) => `Created ${name}. Each topic is a card: open one to add anything you left out.`,
} as const;

/** What each kind is called, what it asks for, and the kind of Tutors card it becomes. */
export const KIND_WORDS: Record<StarterKind, { add: string; name: string; about: string; folder: "talk" | "tutorial" | "web" }> = {
  slides: { add: "Slides (PDF)", name: "Slides", about: "A talk: students open your slides in the PDF viewer.", folder: "talk" },
  "lab-sheet": { add: "Lab sheet (PDF)", name: "Lab sheet", about: "A lab or exercise sheet students open in the PDF viewer.", folder: "tutorial" },
  link: { add: "Link", name: "Link", about: "A card that opens a web page.", folder: "web" },
};

/** The icon a card of each kind shows when the lecturer chooses none: Tutors' usual icon, in the picker's family. */
export const USUAL_ICON: Record<StarterKind | "topic" | "course", string> = {
  course: "fluent-color:book-open-lightbulb-24",
  topic: "fluent-color:library-24",
  slides: "fluent-color:slide-text-sparkle-24",
  "lab-sheet": "fluent-color:clipboard-task-24",
  link: "fluent-color:link-24",
};

/** The usual icon Studio draws for a card of any Tutors kind with no picture or icon of its own (STU-0492). */
const KIND_ICON: Record<string, string> = {
  course: USUAL_ICON.course,
  topic: USUAL_ICON.topic,
  unit: "fluent-color:board-24",
  side: "fluent-color:board-24",
  talk: USUAL_ICON.slides,
  paneltalk: USUAL_ICON.slides,
  tutorial: USUAL_ICON["lab-sheet"],
  lab: "fluent-color:notebook-24",
  note: "fluent-color:document-text-24",
  panelnote: "fluent-color:document-text-24",
  web: USUAL_ICON.link,
  github: "fluent-color:code-24",
  archive: "fluent-color:toolbox-24",
  panelvideo: "fluent-color:video-24",
  quiz: "fluent-color:checkbox-24",
};
export const usualIconFor = (kind: string | null): string => (kind !== null && KIND_ICON[kind]) || USUAL_ICON.topic;

export const newTopic = (n: number): StarterTopic => ({ title: `Topic ${n}`, summary: "", look: { kind: "usual" }, items: [newItem("slides")] });
export const newItem = (kind: StarterKind): StarterItem => ({ kind, title: KIND_WORDS[kind].name, summary: "", look: { kind: "usual" }, pdf: null, url: "" });

/** What the wizard starts with: three topics, each with a set of slides. */
export const starterCourse = (): StarterCourse => ({ look: { kind: "usual" }, topics: [newTopic(1), newTopic(2), newTopic(3)] });

/** The Iconify names a card's settings can hold: "fluent-color:book-24". */
export const isIconName = (name: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*:[a-z0-9]+(-[a-z0-9]+)*$/.test(name);

/** The icons the picker offers, those whose names hold every word searched for (STU-0483). */
export function findIcons(words: string): IconData[] {
  const wanted = words
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "");
  return ICON_DATA.filter((icon) => wanted.every((word) => iconWords(icon.name).some((part) => part.startsWith(word))));
}

/** An icon's name in words: "fluent-color:book-open-24" is "book open". */
export const iconWords = (name: string): string[] =>
  name
    .slice(name.indexOf(":") + 1)
    .split("-")
    .filter((part) => !/^\d+$/.test(part));

/** The icon as an SVG image the screen can show, or null for one the picker doesn't hold. */
export function iconImage(name: string): string | null {
  const icon = ICON_DATA.find((candidate) => candidate.name === name);
  if (icon === undefined) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${icon.width} ${icon.height}">${icon.body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const mediaType = (name: string) => {
  const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return extension === "svg" ? "image/svg+xml" : extension === "jpg" ? "image/jpeg" : `image/${extension}`;
};

/** What a card shows on screen (STU-0488): its picture, its icon, or the usual icon for its kind; never blank. */
export function cardImage(look: CardLook, kind: StarterKind | "topic" | "course"): string {
  if (look.kind === "picture") return `data:${mediaType(look.file.path)};base64,${toBase64(look.file.bytes)}`;
  return (look.kind === "icon" ? iconImage(look.icon) : null) ?? iconImage(USUAL_ICON[kind])!;
}

/** Where a problem is: the course's own card, a topic, or an item in a topic (counted from 0). */
export interface StarterProblem {
  topic: number | null;
  item: number | null;
  message: string;
}

const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const isPdf = (path: string) => path.toLowerCase().endsWith(".pdf");

/** Studio's words for a file a card can't take; these are about the wizard's choices, not a rule. */
export const starterWords = {
  notPdf: (name: string) => `"${fileName(name)}" isn't a PDF. Save it as a PDF (File, then Save as or Export) and add that.`,
  notPicture: (name: string) =>
    `"${fileName(name)}" is not a picture a card can show. Choose a ${PICTURE_TYPES.slice(0, -1)
      .map((type) => type.toUpperCase())
      .join(", ")} or ${PICTURE_TYPES.at(-1)!.toUpperCase()} file.`,
  noTopics: "Add at least one topic.",
  tooManyTopics: `A starter course holds up to ${MAX_TOPICS} topics. Add more once it is made.`,
  tooManyItems: `A topic holds up to ${MAX_ITEMS} cards here. Add more once the course is made.`,
  topicTitle: (n: number) => `Give topic ${n} a title.`,
  itemTitle: (topic: number, kind: StarterKind) => `Give the ${KIND_WORDS[kind].name.toLowerCase()} in topic ${topic} a title.`,
  url: (topic: number) => `Give the link in topic ${topic} a web address starting https:// or http://.`,
  icon: (name: string) => `"${name}" isn't an icon Tutors can show. Choose one from the icons.`,
} as const;

/** Why a file can't be a card's picture, or null when it can (STU-0480). */
export const pictureProblem = (file: DroppedFile): string | null => (isPicture(file.path) ? null : starterWords.notPicture(file.path));
/** Why a file can't be slides or a lab sheet, or null when it can (STU-0486). */
export const pdfProblem = (file: DroppedFile): string | null => (isPdf(file.path) ? null : starterWords.notPdf(file.path));

const lookProblem = (look: CardLook): string | null =>
  look.kind === "picture" ? pictureProblem(look.file) : look.kind === "icon" && !isIconName(look.icon) ? starterWords.icon(look.icon) : null;

/** Every problem that stops the course being created, each naming where it is (STU-0487). */
export function checkStarter(course: StarterCourse): StarterProblem[] {
  const problems: StarterProblem[] = [];
  const at = (topic: number | null, item: number | null, message: string | null) => void (message !== null && problems.push({ topic, item, message }));
  at(null, null, lookProblem(course.look));
  if (course.topics.length === 0) at(null, null, starterWords.noTopics);
  if (course.topics.length > MAX_TOPICS) at(null, null, starterWords.tooManyTopics);
  course.topics.forEach((topic, t) => {
    if (slugify(topic.title) === "") at(t, null, starterWords.topicTitle(t + 1));
    at(t, null, lookProblem(topic.look));
    if (topic.items.length > MAX_ITEMS) at(t, null, starterWords.tooManyItems);
    topic.items.forEach((item, i) => {
      if (slugify(item.title) === "") at(t, i, starterWords.itemTitle(t + 1, item.kind));
      at(t, i, lookProblem(item.look));
      if (item.pdf !== null && item.kind !== "link") at(t, i, pdfProblem(item.pdf));
      if (item.kind === "link" && !/^https?:\/\/\S+\.\S+$/.test(item.url.trim())) at(t, i, starterWords.url(t + 1));
    });
  });
  return problems;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** A folder's name: its kind, its number and a few words of its title ("topic-02-arrays"), as tutors-starter names them. */
const folderName = (kind: string, n: number, title: string) => {
  const words = slugify(title).slice(0, 32).replace(/-+$/, "");
  return words === "" ? `${kind}-${pad(n)}` : `${kind}-${pad(n)}-${words}`;
};

/** A card's page: its icon in its settings when it has one, its title, and the line under it (STU-0481). */
export function cardPage(title: string, summary: string, look: CardLook): string {
  const settings = look.kind === "icon" ? `---\nicon:\n  type: "${look.icon}"\n---\n\n` : "";
  return `${settings}# ${title.trim()}\n${summary.trim() === "" ? "" : `\n${summary.trim()}\n`}`;
}

/** One file of a starter course: text, or the bytes of a picture or a PDF the lecturer added. */
export interface StarterFile {
  path: string;
  content: string | Uint8Array;
}

const pictureOf = (folder: string, look: CardLook): StarterFile[] =>
  look.kind === "picture" ? [{ path: `${folder}/${pictureName(look.file.path)}`, content: look.file.bytes }] : [];

/** The PDF's name in the course: lower case and hyphens, the extension lower case (Tutors compares it as written). */
const pdfName = (path: string, fallback: string) => {
  const stem = slugify(fileName(path).replace(/\.pdf$/i, ""));
  return `${stem === "" ? fallback : stem}.pdf`;
};

/**
 * The files of a starter course's topics (STU-0479): each topic a top-level topic-NN folder with its card, each
 * item a folder of its own inside it (talk-NN for slides, tutorial-NN for a lab sheet, web-NN for a link), each
 * with its card page, its picture when it has one, and its PDF or web address.
 */
export function starterFiles(course: StarterCourse): StarterFile[] {
  return course.topics.flatMap((topic, t) => {
    const folder = folderName("topic", t + 1, topic.title);
    const counts: Partial<Record<StarterKind, number>> = {};
    const items = topic.items.flatMap((item): StarterFile[] => {
      const n = (counts[item.kind] = (counts[item.kind] ?? 0) + 1);
      const kind = KIND_WORDS[item.kind].folder;
      const at = `${folder}/${folderName(kind, n, item.title)}`;
      const page = slugify(item.title) || kind;
      const own: StarterFile[] =
        item.kind === "link"
          ? [{ path: `${at}/weburl`, content: `${item.url.trim()}\n` }]
          : item.pdf === null
            ? []
            : [{ path: `${at}/${pdfName(item.pdf.path, page)}`, content: item.pdf.bytes }];
      return [{ path: `${at}/${page}.md`, content: cardPage(item.title, item.summary, item.look) }, ...own, ...pictureOf(at, item.look)];
    });
    return [{ path: `${folder}/topic.md`, content: cardPage(topic.title, topic.summary, topic.look) }, ...pictureOf(folder, topic.look), ...items];
  });
}

/**
 * The course's own card dressed as the lecturer chose (STU-0480, STU-0481): a picture at the course's top level
 * with the starter icon taken out of properties.yaml, or the chosen icon in its place.
 */
export function dressCourseRoot(files: readonly StarterFile[], look: CardLook): StarterFile[] {
  if (look.kind === "usual") return [...files];
  const dressed = files.map((file) => {
    if (file.path !== "properties.yaml" || typeof file.content !== "string") return file;
    const bare = withoutIcon(file.content).replace(/^# Course card \/ title-bar icon.*\n/m, "");
    return { path: file.path, content: look.kind === "icon" ? `icon:\n  type: "${look.icon}"\n${bare.startsWith("\n") ? "" : "\n"}${bare}` : bare };
  });
  return [...dressed, ...pictureOf("", look).map((file) => ({ ...file, path: file.path.replace(/^\//, "") }))];
}

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "3 topics, with 2 sets of slides, 1 lab sheet and 1 link": what the plan says it creates. */
export function describeStarter(course: StarterCourse): string {
  const items = course.topics.flatMap((topic) => topic.items);
  const of = (kind: StarterKind) => items.filter((item) => item.kind === kind).length;
  const parts = [
    of("slides") > 0 ? counted(of("slides"), "set of slides", "sets of slides") : "",
    of("lab-sheet") > 0 ? counted(of("lab-sheet"), "lab sheet", "lab sheets") : "",
    of("link") > 0 ? counted(of("link"), "link", "links") : "",
  ].filter((part) => part !== "");
  const holding = parts.length === 0 ? "" : `, with ${parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`}`;
  return `${counted(course.topics.length, "topic", "topics")}${holding}`;
}

/** Which way New course opens (STU-0478): the starter wizard, unless the lecturer works in Advanced mode. */
export const firstWayToStart = (advanced: boolean): "starter" | "more" => (advanced ? "more" : "starter");
