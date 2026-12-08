/**
 * End to end: a lecturer rebuilds tutors-sdk's tutors-starter in Studio, through the same AuthoringPort the window
 * drives (the starter wizard, groups and a side panel, uploads, card pictures, icons, videos, links, course settings
 * and who can see the course), and the result is read the way the Tutors generator reads a course. Every item is
 * compared with what the generator built from tutors-starter itself (tests/fixtures/tutors-starter/expected.json),
 * so a change that pulls Studio away from the starter fails here, naming what changed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import type { ArrangePlan, AuthoringPort, ItemPlan } from "../../src/application/ports/authoring.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { createNewCourse } from "../../src/application/use-cases/new-course.ts";
import type { CourseFolder } from "../../src/domain/course-map.ts";
import type { DroppedFile } from "../../src/domain/material.ts";
import { defaultShape } from "../../src/domain/new-course.ts";
import type { StarterCourse, StarterItem } from "../../src/domain/starter-course.ts";

const FIXTURE = "tests/fixtures/tutors-starter";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** What one learning object shows in Tutors, as the comparison reads it. */
interface Shown {
  type: string;
  title: string;
  icon?: string;
  video?: string;
  picture?: boolean;
  steps?: number;
  los?: Shown[];
}
interface Expected {
  course: Shown;
  properties: Record<string, string>;
  students: string[];
}

/** The settings where Studio writes what tutors-starter means in today's Tutors, under another key. */
const KNOWN_DIFFERENCES = [
  // tutors-starter restricts students with `whitelist: 1`, which today's Tutors no longer reads; Studio writes `auth: 1`.
  "properties.yaml whitelist: 1 / (none)",
  "properties.yaml auth: (none) / 1",
];

// ── The lecturer's files ──

/** A picture or PDF from tutors-starter: its kind's first bytes are enough for Studio, which only copies them. */
const stub = (name: string): Uint8Array =>
  /\.pdf$/i.test(name)
    ? encoder.encode("%PDF-1.7\n")
    : /\.zip$/i.test(name)
      ? encoder.encode("PK\u0003\u0004")
      : /\.png$/i.test(name)
        ? Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        : Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const dropped = (name: string): DroppedFile => ({ path: name, bytes: stub(name) });
const uploads = JSON.parse(readFileSync(join(FIXTURE, "uploads.json"), "utf8")) as Record<string, string[]>;
/** Every file of one of tutors-starter's folders, as a lecturer chooses them all in the upload dialog. */
const folderOf = (name: string): DroppedFile[] =>
  uploads[name].map((file) => (file.endsWith(".md") ? { path: file, bytes: readFileSync(join(FIXTURE, "uploads", name, file)) } : dropped(file)));

// ── Reading the course as the Tutors generator does ──

const KIND_TYPE: Record<string, string> = { book: "lab" };
const PICTURE = /\.(png|jpe?g|gif|svg)$/i;
const FRONT = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** A page's `icon:` front matter as the comparison spells it: "uil:flask #398126". */
function iconOf(text: string | null): string | undefined {
  const yaml = text === null ? "" : (FRONT.exec(text)?.[1] ?? (text.includes("icon:") ? text : ""));
  const type = /^\s*type:\s*["']?([^"'\s]+)/m.exec(yaml.slice(yaml.indexOf("icon:")))?.[1];
  if (!yaml.includes("icon:") || type === undefined) return undefined;
  const raw = /^\s*colou?r:\s*["']?([^"'\s]+)/m.exec(yaml.slice(yaml.indexOf("icon:")))?.[1] ?? "";
  const colour = ({ red: "ff0000", green: "008000" } as Record<string, string>)[raw.replace(/^#/, "").toLowerCase()] ?? raw.replace(/^#/, "").toLowerCase();
  return colour === "" || colour === "currentcolor" ? type : `${type} #${colour}`;
}

/** A page's first line without its hashes, as Tutors titles a card. */
const headingOf = (text: string) => (text.replace(FRONT, "").trimStart().split("\n")[0] ?? "").replace(/^#+/, "").trim();

async function shown(fs: MemoryFileSystem, folder: CourseFolder): Promise<Shown> {
  const read = async (path: string) => ((await fs.exists(path)) ? decoder.decode(await fs.read(path)) : null);
  const type = folder.path === "" ? "course" : (KIND_TYPE[folder.kind!] ?? folder.kind!);
  const descriptor = folder.path === "" ? "course.md" : courseRules.descriptorOf(folder);
  const page = descriptor === undefined ? null : await read(descriptor);
  const out: Shown = { type, title: page === null ? "" : headingOf(page) };
  if (type === "lab") {
    // A lab with img/main.* is titled by its first step's name (01.Lab-01.md: "Lab-01"), else by its first heading.
    const steps = folder.files.filter((file) => /^\d{2}\..+\.md$/.test(file.name)).sort((a, b) => a.name.localeCompare(b.name));
    const img = (await fs.exists(`${folder.path}/img`)) ? (await fs.list(`${folder.path}/img`)).map((entry) => entry.name) : [];
    const main = img.some((name) => /^main\./.test(name));
    const first = steps[0] === undefined ? "" : (await read(steps[0].path))!;
    out.title = main ? steps[0].name.slice(steps[0].name.indexOf(".") + 1, steps[0].name.lastIndexOf(".")) : headingOf(first);
    const icon = iconOf(first);
    if (icon) out.icon = icon;
    if (main || folder.files.some((file) => PICTURE.test(file.name))) out.picture = true;
    out.steps = steps.length;
  } else {
    const icon = folder.path === "" ? iconOf(await read("properties.yaml")) : iconOf(page);
    if (icon) out.icon = icon;
    if (folder.files.some((file) => PICTURE.test(file.name))) out.picture = true;
  }
  const video = await read(`${folder.path === "" ? "" : `${folder.path}/`}videoid`);
  if (video !== null && video.trim() !== "") out.video = video.trim().split("/").pop();
  const holds = ["course", "topic", "unit", "side"].includes(type);
  const kids = !holds ? [] : await Promise.all(folder.children.filter((child) => child.kind !== null && child.kind !== "course").map((child) => shown(fs, child)));
  // The generator looks inside the course, topics, units and side units only; a note's archives/ are its own files.
  if (["course", "topic", "unit", "side"].includes(type) && kids.length > 0) out.los = kids;
  return out;
}

const norm = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();
const said = (value: unknown) => (value === undefined ? "(none)" : String(value));

/** Every way Studio's course differs from tutors-starter, item by item, as "where what: starter / studio". */
function differences(starter: Shown, studio: Shown, where = "Course"): string[] {
  const out: string[] = [];
  for (const field of ["type", "title", "icon", "video", "steps"] as const)
    if (starter[field] !== studio[field]) out.push(`${where} ${field}: ${said(starter[field])} / ${said(studio[field])}`);
  // Tutors shows a card's icon over its picture, so a picture under an icon is not seen.
  if (starter.icon === undefined && Boolean(starter.picture) !== Boolean(studio.picture)) out.push(`${where} picture: ${Boolean(starter.picture)} / ${Boolean(studio.picture)}`);
  const theirs = [...(studio.los ?? [])];
  for (const lo of starter.los ?? []) {
    let at = theirs.findIndex((other) => other.type === lo.type && norm(other.title) === norm(lo.title));
    if (at === -1) at = theirs.findIndex((other) => other.type === lo.type && (lo.type === "lab" || other.title === "" || lo.title === ""));
    const label = `${where} / ${lo.title || lo.type}`;
    if (at === -1) {
      out.push(`${label}: ${lo.type} / (missing)`);
      continue;
    }
    out.push(...differences(lo, theirs.splice(at, 1)[0], label));
  }
  for (const extra of theirs) out.push(`${where} / ${extra.title || extra.type}: (none) / ${extra.type}`);
  return out;
}

const setting = (text: string, key: string) =>
  new RegExp(`^${key}:\\s*(.*)$`, "m")
    .exec(text)?.[1]
    ?.trim()
    .replace(/^['"]|['"]$/g, "");

// ── The rebuild ──

async function rebuild(): Promise<MemoryFileSystem> {
  let fs!: MemoryFileSystem;
  const item = (kind: StarterItem["kind"], title: string, pdf: string): StarterItem => ({ kind, title, summary: "", look: { kind: "usual" }, pdf: dropped(pdf), url: "" });
  const starter: StarterCourse = {
    look: { kind: "picture", file: dropped("course.png") },
    topics: [
      {
        title: "Simple Units",
        summary: "This topic has 2 units - each unit has lectures + lab",
        look: { kind: "picture", file: dropped("simple-units.png") },
        items: [item("slides", "Lecture 1", "introduction.pdf"), item("slides", "Lecture 2", "explore.pdf")],
      },
      { title: "Units with Videos", summary: "This topic has 2 units - these have video resources", look: { kind: "picture", file: dropped("units-with-videos.png") }, items: [] },
      {
        title: "Side Units +",
        summary: "This topic has a side unit + units that link to archives, zoom calls and podcasts",
        look: { kind: "picture", file: dropped("side-units.png") },
        items: [],
      },
    ],
  };
  let ids = 0;
  const made = await createNewCourse(
    {
      rules: courseRules,
      newId: () => `plan-${++ids}`,
      makeFolder: async () => (fs = new MemoryFileSystem()),
    },
    { name: "Tutors Starter", lecturer: "Your Name Here, WIT", weeks: 3, shape: defaultShape, project: false, starter },
  );
  expect(made.ok, made.ok ? "" : made.reason).toBe(true);
  const authoring: AuthoringPort = createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => `plan-${++ids}` });

  const accept = async (planned: ArrangePlan | ItemPlan, what: string) => {
    expect(planned.ok, `${what}: ${planned.ok ? "" : planned.message}`).toBe(true);
    if (planned.ok) expect(await authoring.apply(planned.plan), what).toEqual({ ok: true });
  };
  const tree = () => courseRules.buildTree(fs);
  const find = async (title: string, inside = ""): Promise<string> => {
    const walk = (folder: CourseFolder): CourseFolder | undefined =>
      folder.title === title && folder.path.startsWith(inside) ? folder : folder.children.map(walk).find((found) => found !== undefined);
    const found = walk(await tree());
    expect(found, `Studio has no "${title}"`).toBeDefined();
    return found!.path;
  };
  const add = async (inside: string, word: string, title: string, address?: string): Promise<string> => {
    const planned = await authoring.planItem(inside, word, title, address);
    await accept(planned, `Add ${word} "${title}"`);
    return planned.ok ? planned.folder : "";
  };
  const picture = async (folder: string, name: string) => accept(await authoring.planPicture(folder, dropped(name)), `Picture ${name}`);
  const icon = async (folder: string, name: string, colour = "") => accept(await authoring.planIcon(folder, name, colour), `Icon ${name}`);
  const upload = async (folder: string, files: DroppedFile[]) => accept(await authoring.planUpload(folder, files), `Upload to ${folder}`);
  const lecture = async (group: string, title: string, pdf: string, look: { pic?: string; ico?: [string, string]; vid?: [string, string?, string?] } = {}) => {
    const folder = await add(group, "Lecture", title);
    await upload(folder, [dropped(pdf)]);
    if (look.pic) await picture(folder, look.pic);
    if (look.ico) await icon(folder, ...look.ico);
    if (look.vid) await accept(await authoring.planVideo(folder, ...look.vid), `Video on ${title}`);
  };
  const lab = async (group: string, title: string, upload_: string, ico?: [string, string]) => {
    const folder = await add(group, "Lab", title);
    await upload(folder, folderOf(upload_));
    if (ico) await icon(folder, ...ico);
  };
  const reading = async (group: string, title: string, upload_: string, pic?: string) => {
    const folder = await add(group, "Reading", title);
    await upload(folder, folderOf(upload_));
    if (pic) await picture(folder, pic);
  };
  const archive = async (group: string, zip: string) => {
    const planned = await authoring.planMaterial(group, [dropped(zip)]);
    expect(planned.plan, `Drop ${zip}`).not.toBeNull();
    expect(await authoring.apply(planned.plan!)).toEqual({ ok: true });
    return planned.placed[0].folder;
  };

  // Topic 1: a group holding the wizard's two lectures, a lab, and a group of supporting resources.
  const topic1 = await find("Simple Units");
  const main = await add(topic1, "Group", "Main Lesson");
  for (const title of ["Lecture 1", "Lecture 2"]) await accept(await authoring.planArrange({ action: "move", item: await find(title), into: main }), `Move ${title}`);
  await picture(await find("Lecture 1"), "introduction.png");
  await picture(await find("Lecture 2"), "explore.png");
  await lab(main, "Lab-01", "lab-01");
  const resources = await add(topic1, "Group", "Supporting Resources");
  await reading(resources, "Note 1", "note-1", "note-1.png");
  const site = await add(resources, "Link", "Web Site 1", "https://tutors.dev/");
  await picture(site, "tutors-web-site.png");
  await picture(await archive(resources, "Resource 1.zip"), "archive-1.png");

  // Topic 2: videos and coloured icons.
  const topic2 = await find("Units with Videos");
  const unit3 = await add(topic2, "Group", "Unit 3 Title");
  await icon(unit3, "heroicons-outline:book-open", "#00979b");
  await lecture(unit3, "Lecture", "lecture.pdf", { pic: "lecture.png", vid: ["https://www.youtube.com/watch?v=1MMnr8gRIkQ", "6:52", "19:33"] });
  await lab(unit3, "Lab-03", "lab-03", ["uil:flask", "#398126"]);
  await reading(unit3, "Note Example", "note-ex", "note-ex.png");
  await icon(await add(unit3, "Video link", "01: Overview", "https://www.youtube.com/watch?v=n8EYEhOPIm4"), "heroicons-outline:book-open", "#ff0000");
  const unit4 = await add(topic2, "Group", "Unit 4 Title");
  await icon(unit4, "heroicons-outline:book-open", "#ff0000");
  await lecture(unit4, "Lecture 8", "lecture-8.pdf", { ico: ["uil:presentation", "#00979b"] });
  await lab(unit4, "Lab-04", "lab-04", ["uil:flask", "#398126"]);
  await reading(unit4, "This is a note with at TOC", "note-2");
  await picture(await add(unit4, "Link", "Tutors", "https://tutors.dev/"), "tutors.png");
  await picture(await archive(unit4, "Resource I.zip"), "archive-2.png");

  // Topic 3: units with icons, links with icons, and an untitled side panel of labs.
  const topic3 = await find("Side Units +");
  const unit5 = await add(topic3, "Group", "Unit 5 Title");
  await icon(unit5, "heroicons-outline:book-open", "#00979b");
  await lecture(unit5, "Lecture 1", "lecture-1.pdf", { ico: ["fad:logo-audacity", "#1bce8d"] });
  await lecture(unit5, "Lecture 2", "lecture-2b.pdf", { ico: ["mdi:beehive-outline", "#008000"] });
  await lab(unit5, "Lab-01", "lab-01b", ["logos:surge", "#008000"]);
  await icon(await archive(unit5, "Resource I.zip"), "uil:archive", "#00979b");
  const unit6 = await add(topic3, "Group", "Unit 6 Title");
  await icon(unit6, "heroicons-outline:book-open", "#00979b");
  await lecture(unit6, "Lecture 10", "lecture-10.pdf", { ico: ["uil:presentation", "#00979b"], vid: ["https://youtu.be/BpwNfye_0Sg"] });
  await icon(await add(unit6, "Link", "Zoom Morning Room", "https://zoom.us/j/98656217057"), "uil:video", "#cd344f");
  await icon(await add(unit6, "Link", "Podcast", "https://anchor.fm/the-machine/episodes/Ep-5-Approaching-IT-as-an-Adult-Learner-e2jisn"), "uil:headphones", "#cd344f");
  const side = await add(topic3, "Side panel", "");
  await lab(side, "Lab-05", "lab-05", ["uil:flask", "#398126"]);
  await lab(side, "Lab-06", "lab-06", ["uil:flask", "#398126"]);

  // The course: its links and settings, then who can see it.
  const now = await authoring.courseSettings();
  await accept(
    await authoring.planSettings({
      links: {
        ...now.links,
        moodle: "https://moodle.wit.ie",
        slack: "https://slack.com",
        teams:
          "https://teams.microsoft.com/l/meetup-join/19:bfb1c5e1dc544a15aad4970615308c68@thread.tacv2/1642582130892?context=%7B%22Tid%22:%22b8b437b8-eda2-4e59-99a2-214c4401dfdf%22,%22Oid%22:%22f2343097-cc41-418d-a249-79619b6c32de%22%7D",
        zoom: "https://zoom.us/",
        youtube: "https://www.youtube.com/",
        github: "https://github.com/tutors-sdk/tutors-starter/blob/master",
      },
      lightboxPdf: true,
      llm: 2,
      parent: "https://tutors.dev/course/tutors-reference-manual",
    }),
    "Links and settings",
  );
  await accept(
    await authoring.planEnrollment({
      signIn: true,
      hidden: false,
      educators: [],
      students: [
        { id: "edeleastar", name: "Eamonn de Leasytar" },
        { id: "edel020", name: "Student McStudious" },
      ],
    }),
    "Who can see it",
  );
  return fs;
}

describe("Studio rebuilds tutors-starter", () => {
  it("matches what the Tutors generator builds from tutors-starter, item by item", async () => {
    const expected = JSON.parse(readFileSync(join(FIXTURE, "expected.json"), "utf8")) as Expected;
    const fs = await rebuild();
    const course = await shown(fs, await courseRules.buildTree(fs));
    const properties = decoder.decode(await fs.read("properties.yaml"));
    const enrollment = (await fs.exists("enrollment.yaml")) ? decoder.decode(await fs.read("enrollment.yaml")) : "";

    const found = differences(expected.course, course);
    const keys = new Set([...Object.keys(expected.properties), "auth", "private"]);
    for (const key of keys) {
      const theirs = setting(properties, key);
      if (expected.properties[key] !== theirs) found.push(`properties.yaml ${key}: ${said(expected.properties[key])} / ${said(theirs)}`);
    }
    const students = [...enrollment.matchAll(/^\s*(?:github|id):\s*(\S+)/gm)].map((match) => match[1]).sort();
    if (students.join() !== expected.students.join()) found.push(`enrollment.yaml students: ${expected.students.join()} / ${students.join()}`);

    expect(found).toEqual(KNOWN_DIFFERENCES);
  });
});
