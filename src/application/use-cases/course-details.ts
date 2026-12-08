import { findFolder } from "../../domain/arrange.ts";
import type { CourseFolder } from "../../domain/course-map.ts";
import {
  creditsOf,
  DRAWN_PICTURE_BYTES,
  frontMatterOf,
  hasIcon,
  iconNameOf,
  iconColourOf,
  isIconName,
  colourText,
  COURSE_ICON_COLOUR,
  ICON_WORDS,
  isDate,
  isPicture,
  notAPicture,
  pageWithIcon,
  pageWithoutIcon,
  pictureImage,
  pictureName,
  startOf,
  withCredits,
  withoutIcon,
  yamlWithIcon,
  type CardPicture,
  type CourseDetails,
} from "../../domain/course-details.ts";
import { BIN_FOLDER, binName } from "../../domain/history.ts";
import { LAB_CARD_FOLDER, isLabCardPicture, labCardPictureName } from "../../domain/lab-steps.ts";
import { type CourseSettings, SETTINGS_WORDS, settingsChanges, settingsFrom, withSetting } from "../../domain/course-settings.ts";
import { readVideoFile, VIDEO_FILE, VIDEO_KINDS, VIDEO_WORDS, videoFile, videoLine, type CardVideo } from "../../domain/card-video.ts";
import type { DroppedFile } from "../../domain/material.ts";
import type { FileOp } from "../../domain/plan.ts";
import type { ArrangePlan } from "../ports/authoring.ts";
import type { CourseRulesPort } from "../ports/course-rules.ts";
import type { FileSystemPort } from "../ports/file-system.ts";

const PROPERTIES = "properties.yaml";
const CALENDAR = "calendar.yaml";
const ALREADY = "That is already how the course is.";
const NO_PICTURE = "This card already shows the usual icon for its kind. There is no picture to remove.";

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const encode = (text: string) => new TextEncoder().encode(text);
const joined = (folder: string, name: string) => (folder === "" ? name : `${folder}/${name}`);
const topicCount = (folder: CourseFolder): number => (folder.kind === "topic" ? 1 : 0) + folder.children.reduce((sum, child) => sum + topicCount(child), 0);

/** Course details and card pictures (feature 6): read from the course, changed only through accepted plans. */
export function courseDetailsUseCases(deps: { fs: FileSystemPort; rules: CourseRulesPort; newId: () => string }) {
  const { fs, rules } = deps;
  const readText = async (path: string) => ((await fs.exists(path)) ? decode(await fs.read(path)) : null);

  /** Where a folder's icon is set: properties.yaml for the course, else its card's page. */
  const settingsOf = (folder: CourseFolder) => (folder.path === "" ? PROPERTIES : rules.descriptorOf(folder));

  /**
   * The pictures that are a folder's card picture. A lab's is img/main.*, as Tutors reads it; the pictures beside its
   * steps and in img/ are what the steps show, so a card change never touches them (STU-0551).
   */
  async function cardPictureFiles(folder: CourseFolder): Promise<{ name: string; path: string }[]> {
    if (folder.kind !== "lab") return folder.files.filter((file) => isPicture(file.name));
    const pictures = joined(folder.path, LAB_CARD_FOLDER);
    if (!(await fs.exists(pictures))) return [];
    return (await fs.list(pictures))
      .filter((entry) => entry.kind === "file" && isLabCardPicture(entry.name))
      .map((entry) => ({ name: entry.name, path: `${pictures}/${entry.name}` }));
  }

  /** What a folder's card shows, with the picture's image to draw (STU-0492) and the icon's name when its settings give one. */
  async function pictureOf(folder: CourseFolder): Promise<CardPicture> {
    const picture = (await cardPictureFiles(folder))[0];
    if (picture !== undefined) {
      const bytes = await fs.read(picture.path);
      return bytes.length <= DRAWN_PICTURE_BYTES ? { kind: "picture", name: picture.name, image: pictureImage(picture.name, bytes) } : { kind: "picture", name: picture.name };
    }
    const settings = settingsOf(folder);
    const text = settings === undefined ? null : await readText(settings);
    const yaml = text === null ? "" : folder.path === "" ? text : frontMatterOf(text);
    if (hasIcon(yaml)) {
      const colour = iconColourOf(yaml);
      return {
        kind: "icon",
        ...(iconNameOf(yaml) === null ? {} : { icon: iconNameOf(yaml)! }),
        ...(colour === null || colour.toLowerCase() === COURSE_ICON_COLOUR.toLowerCase() ? {} : { colour }),
      };
    }
    return { kind: "usual" };
  }

  async function cardPicture(path: string): Promise<CardPicture> {
    const folder = findFolder(await rules.buildTree(fs), path);
    return folder === undefined ? { kind: "usual" } : pictureOf(folder);
  }

  /** What the card of each folder inside `path` shows, by its path, read from one reading of the course (STU-0492). */
  async function cardPictures(path: string): Promise<Record<string, CardPicture>> {
    const folder = findFolder(await rules.buildTree(fs), path);
    if (folder === undefined) return {};
    const children = folder.children.filter((child) => child.kind !== null);
    return Object.fromEntries(await Promise.all(children.map(async (child) => [child.path, await pictureOf(child)] as const)));
  }

  async function courseDetails(): Promise<CourseDetails> {
    const tree = await rules.buildTree(fs);
    const calendar = await readText(CALENDAR);
    return {
      title: tree.title ?? "",
      credits: creditsOf((await readText(PROPERTIES)) ?? ""),
      start: calendar === null ? null : startOf(calendar),
      weeks: topicCount(tree),
    };
  }

  /** The course's links and settings in properties.yaml (STU-0535). Reads only. */
  async function courseSettings(): Promise<CourseSettings> {
    return settingsFrom((await readText(PROPERTIES)) ?? "");
  }

  return {
    courseDetails,
    courseSettings,
    cardPicture,
    cardPictures,

    /** The plan that writes the course's links and settings into properties.yaml, only the lines that differ (STU-0535 to STU-0538). */
    async planSettings(wanted: CourseSettings): Promise<ArrangePlan> {
      const text = (await readText(PROPERTIES)) ?? "";
      const found = settingsChanges(settingsFrom(text), wanted);
      if (!found.ok) return found;
      if (found.changes.length === 0) return { ok: false, message: SETTINGS_WORDS.same };
      const yaml = found.changes.reduce((now, change) => withSetting(now, change.key, change.value), text);
      const summary = `Change the course's links and settings: ${found.changes.map((change) => change.said).join(", ")}`;
      return { ok: true, plan: { id: deps.newId(), summary, ops: [{ op: "write", path: PROPERTIES, content: encode(yaml) }] }, notes: [], select: "" };
    },

    /** The plan that gives the course a new title, credits or start date; only what differs is written. */
    async planDetails(wanted: { title: string; credits: string; start: string | null }): Promise<ArrangePlan> {
      const now = await courseDetails();
      const ops: FileOp[] = [];
      const said: string[] = [];
      const title = wanted.title.replace(/\s+/g, " ").trim();
      if (title !== now.title.replace(/\s+/g, " ").trim()) {
        const planned = await rules.rewire(fs, { action: "retitle", item: "", title });
        if (!planned.ok) return { ok: false, message: planned.reason };
        ops.push(...planned.ops);
        said.push(`call the course "${title}"`);
      }
      if (wanted.credits.replace(/\s+/g, " ").trim() !== now.credits) {
        const properties = (await readText(PROPERTIES)) ?? "";
        ops.push({ op: "write", path: PROPERTIES, content: encode(withCredits(properties, wanted.credits)) });
        said.push(wanted.credits.trim() === "" ? "take out the credits" : `credit it to ${wanted.credits.replace(/\s+/g, " ").trim()}`);
      }
      if (wanted.start !== null && wanted.start !== now.start) {
        if (!isDate(wanted.start)) return { ok: false, message: `"${wanted.start}" is not a date. Give the day teaching starts, such as 2027-01-25.` };
        if (now.weeks === 0) return { ok: false, message: "This course has no topics to date yet. Add a topic first." };
        ops.push({ op: "write", path: CALENDAR, content: encode(rules.calendar(title || now.title, now.weeks, wanted.start)) });
        said.push(`date its ${now.weeks === 1 ? "week" : `${now.weeks} weeks`} from ${wanted.start}`);
      }
      if (ops.length === 0) return { ok: false, message: ALREADY };
      const summary = `Change the course details: ${said.join(", ")}`;
      return { ok: true, plan: { id: deps.newId(), summary, ops }, notes: [], select: "" };
    },

    /**
     * The plan that makes a file a card's picture: copied into the folder under a plain name, any picture
     * already there moved to the bin (Tutors shows the first it finds), and the icon that would show
     * instead taken out of the card's settings.
     */
    async planPicture(path: string, file: DroppedFile): Promise<ArrangePlan> {
      if (!isPicture(file.path)) return { ok: false, message: notAPicture(file.path) };
      const folder = findFolder(await rules.buildTree(fs), path);
      if (folder === undefined || (path !== "" && folder.kind === null)) return { ok: false, message: `Studio can't find "${path}" in this course.` };
      const name = folder.kind === "lab" ? labCardPictureName(file.path) : pictureName(file.path);
      const ops: FileOp[] = [];
      const binned = new Set((await fs.exists(BIN_FOLDER)) ? (await fs.list(BIN_FOLDER)).map((entry) => entry.name) : []);
      for (const old of await cardPictureFiles(folder)) {
        const to = binName(old.name, binned);
        binned.add(to);
        ops.push({ op: "move", from: old.path, to: `${BIN_FOLDER}/${to}` });
      }
      ops.push({ op: "write", path: joined(path, name), content: file.bytes });
      const settings = settingsOf(folder);
      const text = settings === undefined ? null : await readText(settings);
      if (settings !== undefined && text !== null) {
        const without = path === "" ? withoutIcon(text) : pageWithoutIcon(text);
        if (without !== text) ops.push({ op: "write", path: settings, content: encode(without) });
      }
      const where = path === "" ? "the course" : `"${folder.title ?? folder.name}"`;
      return { ok: true, plan: { id: deps.newId(), summary: `Show ${name.split("/").pop()} on the card for ${where}`, ops }, notes: [], select: path };
    },

    /**
     * The plan that shows an icon on a card (STU-0493): the icon's name written into the card's settings (or
     * properties.yaml for the course), and any picture in the folder moved to the bin, since Tutors shows one or the other.
     */
    async planIcon(path: string, icon: string, colour = ""): Promise<ArrangePlan> {
      const name = icon.trim();
      if (!isIconName(name)) return { ok: false, message: ICON_WORDS.notAName(name) };
      const tint = colourText(colour);
      if (tint === null) return { ok: false, message: ICON_WORDS.notAColour(colour.trim()) };
      const folder = findFolder(await rules.buildTree(fs), path);
      if (folder === undefined || (path !== "" && folder.kind === null)) return { ok: false, message: `Studio can't find "${path}" in this course.` };
      const settings = settingsOf(folder);
      if (settings === undefined) return { ok: false, message: `Studio can't find the card page for "${folder.title ?? folder.name}".` };
      const ops: FileOp[] = [];
      const binned = new Set((await fs.exists(BIN_FOLDER)) ? (await fs.list(BIN_FOLDER)).map((entry) => entry.name) : []);
      // A lab keeps img/main.*: Tutors shows the icon over it and titles the lab by it (STU-0551).
      for (const old of folder.kind === "lab" ? [] : await cardPictureFiles(folder)) {
        const to = binName(old.name, binned);
        binned.add(to);
        ops.push({ op: "move", from: old.path, to: `${BIN_FOLDER}/${to}` });
      }
      const text = (await readText(settings)) ?? "";
      const withIcon = path === "" ? yamlWithIcon(text, name, tint) : pageWithIcon(text, name, tint);
      if (withIcon !== text) ops.push({ op: "write", path: settings, content: encode(withIcon) });
      if (ops.length === 0) return { ok: false, message: ALREADY };
      const where = path === "" ? "the course" : `"${folder.title ?? folder.name}"`;
      const summary = tint === "" ? `Show an icon on the card for ${where}` : `Show an icon in ${tint} on the card for ${where}`;
      return { ok: true, plan: { id: deps.newId(), summary, ops }, notes: [], select: path };
    },

    /** The video on a folder's card (STU-0523), or null for none. Reads only. */
    async cardVideo(path: string): Promise<CardVideo | null> {
      const text = await readText(joined(path, VIDEO_FILE));
      return text === null ? null : readVideoFile(text);
    },

    /**
     * The plan that puts a video on a lecture's, lab's or topic's card (STU-0523, STU-0524): its id, and the part to
     * play when a start or stop is given, written to the folder's videoid file, as Tutors reads it.
     */
    async planVideo(path: string, address: string, start = "", end = ""): Promise<ArrangePlan> {
      const folder = findFolder(await rules.buildTree(fs), path);
      if (folder === undefined || path === "" || folder.kind === null) return { ok: false, message: `Studio can't find "${path}" in this course.` };
      if (!VIDEO_KINDS.includes(folder.kind)) return { ok: false, message: VIDEO_WORDS.notHere(folder.kind) };
      const made = videoFile(address, start, end);
      if (!made.ok) return made;
      const file = joined(path, VIDEO_FILE);
      if ((await readText(file))?.trim() === made.text.trim()) return { ok: false, message: VIDEO_WORDS.same };
      const where = `"${folder.title ?? folder.name}"`;
      return {
        ok: true,
        plan: { id: deps.newId(), summary: `Play the video ${videoLine(made.video)} on the card for ${where}`, ops: [{ op: "write", path: file, content: encode(made.text) }] },
        notes: [],
        select: path,
      };
    },

    /** The plan that takes a card's video off (STU-0525): its videoid file moved to the bin, where Changes can put it back. */
    async planVideoRemoval(path: string): Promise<ArrangePlan> {
      const file = joined(path, VIDEO_FILE);
      if (path === "" || !(await fs.exists(file))) return { ok: false, message: VIDEO_WORDS.noVideo };
      const folder = findFolder(await rules.buildTree(fs), path);
      const binned = new Set((await fs.exists(BIN_FOLDER)) ? (await fs.list(BIN_FOLDER)).map((entry) => entry.name) : []);
      const where = `"${folder?.title ?? folder?.name ?? path}"`;
      return {
        ok: true,
        plan: { id: deps.newId(), summary: `Take the video off the card for ${where}`, ops: [{ op: "move", from: file, to: `${BIN_FOLDER}/${binName(VIDEO_FILE, binned)}` }] },
        notes: [],
        select: path,
      };
    },

    /**
     * The plan that takes a card's picture away (STU-0369, STU-0370): every picture in the folder moved to
     * the bin and any icon taken out of the card's settings, so the card shows the usual icon for its kind.
     */
    async planPictureRemoval(path: string): Promise<ArrangePlan> {
      const folder = findFolder(await rules.buildTree(fs), path);
      if (folder === undefined || (path !== "" && folder.kind === null)) return { ok: false, message: `Studio can't find "${path}" in this course.` };
      const ops: FileOp[] = [];
      const binned = new Set((await fs.exists(BIN_FOLDER)) ? (await fs.list(BIN_FOLDER)).map((entry) => entry.name) : []);
      for (const old of await cardPictureFiles(folder)) {
        const to = binName(old.name, binned);
        binned.add(to);
        ops.push({ op: "move", from: old.path, to: `${BIN_FOLDER}/${to}` });
      }
      const settings = settingsOf(folder);
      const text = settings === undefined ? null : await readText(settings);
      if (settings !== undefined && text !== null) {
        const without = path === "" ? withoutIcon(text) : pageWithoutIcon(text);
        if (without !== text) ops.push({ op: "write", path: settings, content: encode(without) });
      }
      if (ops.length === 0) return { ok: false, message: NO_PICTURE };
      const where = path === "" ? "the course" : `"${folder.title ?? folder.name}"`;
      return { ok: true, plan: { id: deps.newId(), summary: `Show the usual icon on the card for ${where}`, ops }, notes: [], select: path };
    },
  };
}
