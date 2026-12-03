import { describe, expect, it } from "vitest";
import type { MapNode } from "../../src/domain/course-map.ts";
import {
  cardCounts,
  cardCountsLine,
  cardLine,
  cardTopics,
  cardIndex,
  cardLinkFiles,
  cardsCount,
  cardWhere,
  findCards,
  readTutorsCards,
  reuseLine,
  typeName,
  type TutorsCards,
} from "../../src/domain/tutors-cards.ts";

const harvest = (courses: unknown[]) => JSON.stringify({ schema: "tutors-card-catalogue/1", harvestedAt: "2026-12-03T06:23:00Z", courses });
const course = (over: Record<string, unknown> = {}) => ({
  id: "web",
  title: "Web Development",
  summary: "Build web apps.",
  img: "https://web.netlify.app/course.png",
  icon: null,
  link: "https://tutors.dev/course/web",
  credits: "SETU",
  visits: 50,
  licence: null,
  topics: [
    { id: "topic-01", path: "topic-01", title: "Git", summary: "", img: null, icon: { type: "fluent:branch-24", color: "#ff0000" }, link: "https://tutors.dev/topic/web/topic-01" },
  ],
  ...over,
});
const read = (json: string): TutorsCards => {
  const got = readTutorsCards(json);
  if (!got.ok) throw new Error(got.problem);
  return got.cards;
};

describe("reading the harvest (ADR 0080)", () => {
  it("keeps cards with a title and a tutors.dev link, and leaves the rest out", () => {
    const cards = read(
      harvest([
        course(),
        course({ id: "elsewhere", link: "https://example.org/course/x" }),
        course({ id: "untitled", title: "  " }),
        course({ id: "odd", link: "https://tutors.dev/course/odd", img: "http://insecure/x.png", icon: { type: "<script>" }, visits: "many" }),
      ]),
    );
    expect(cards.courses.map((c) => c.id)).toEqual(["web", "odd"]);
    expect(cards.courses[1]).toMatchObject({ img: null, icon: null, visits: 0, reuse: "link" });
    expect(cards.courses[0].topics[0].icon).toEqual({ type: "fluent:branch-24", color: "ff0000" });
  });

  it("refuses what isn't a card catalogue (STU-0505)", () => {
    expect(readTutorsCards("not json")).toEqual({ ok: false, problem: "The Tutors cards file isn't JSON." });
    expect(readTutorsCards("null")).toMatchObject({ ok: false });
    expect(readTutorsCards(JSON.stringify({ schema: "tutors-card-catalogue/1" }))).toMatchObject({ ok: false });
  });

  it("a licence named makes the course licensed; none is link only (STU-0503)", () => {
    const [named, none] = read(harvest([course({ licence: "CC-BY-4.0" }), course({ id: "b" })])).courses;
    expect(named.reuse).toBe("licensed");
    expect(reuseLine(named)).toBe("Licence CC-BY-4.0");
    expect(reuseLine(none)).toBe("Link only: the course names no licence");
  });
});

describe("searching the cards (STU-0501)", () => {
  const index = cardIndex(read(harvest([course(), course({ id: "busy", title: "Git in Depth", link: "https://tutors.dev/course/busy", visits: 900, topics: [] })])));
  it("finds by the start of words, titles that start with them first", () => {
    expect(findCards(index, "git").map((e) => e.card.title)).toEqual(["Git in Depth", "Git"]);
    expect(findCards(index, "web").map((e) => `${e.kind}:${e.card.title}`)).toEqual(["course:Web Development", "topic:Git"]);
    expect(findCards(index, "  ")).toEqual([]);
    expect(findCards(index, "g", 1)).toHaveLength(1);
  });
  it("says how many", () => {
    expect(cardsCount(0, " x ")).toBe('No Tutors card is called "x". Try fewer or shorter words.');
    expect(cardsCount(1, "x")).toBe("1 card.");
    expect(cardsCount(25, "x")).toBe("The first 25 cards. Add a word to narrow them.");
  });
});

describe("a card as a link (STU-0502, STU-0503)", () => {
  const index = cardIndex(read(harvest([course({ icon: { type: "fluent:globe-24" } })])));
  it("a course card: its icon, title, summary and credit, and its link", () => {
    expect(cardLinkFiles(index[0])).toEqual([
      { path: "web.md", content: "---\nicon:\n  type: fluent:globe-24\n---\n\n# Web Development\n\nBuild web apps. A Tutors course by SETU.\n" },
      { path: "weburl", content: "https://tutors.dev/course/web\n" },
    ]);
  });
  it("a topic card with no summary says where it is from", () => {
    expect(cardLinkFiles(index[1])[0].content).toBe("---\nicon:\n  type: fluent:branch-24\n  color: ff0000\n---\n\n# Git\n\nFrom Web Development on Tutors.\n");
  });
});

describe("the topics a card can go into (STU-0507)", () => {
  const node = (path: string, kind: string | null, title: string | null, children: MapNode[] = [], excluded = false): MapNode => ({
    path,
    name: path.split("/").pop() ?? "",
    title,
    kind,
    label: null,
    unpublished: excluded,
    excluded,
    status: "ok",
    findings: [],
    children,
  });
  it("every topic students see, under units too, in order", () => {
    const map = node("", "course", "C", [
      node("unit-1", "unit", "U", [node("unit-1/topic-01", "topic", "Week 1"), node("unit-1/topic-02", "topic", null)]),
      node("topic-03", "topic", "Hidden", [], true),
      node("side", "side", "S", [node("side/talk-01", "talk", "T")]),
    ]);
    expect(cardTopics(map)).toEqual([
      { path: "unit-1/topic-01", title: "Week 1" },
      { path: "unit-1/topic-02", title: "topic-02" },
    ]);
  });
});

describe("cards at every size (STU-0510, STU-0511)", () => {
  const items = [
    {
      id: "lab",
      type: "lab",
      path: "topic-01/lab",
      title: "Branching",
      summary: "",
      img: null,
      icon: null,
      link: "https://tutors.dev/lab/web/topic-01/lab",
      steps: [
        { id: "01", title: "Merge", link: "https://tutors.dev/lab/web/topic-01/lab/01" },
        { id: "02", title: "Off Tutors", link: "https://example.com/x" },
      ],
    },
    { id: "pv", type: "panelvideo", path: "topic-01/pv", title: "Demo", summary: "Watch it.", img: null, icon: null, link: "https://tutors.dev/video/web/topic-01/pv", steps: [] },
    { id: "w", type: "web", path: "topic-01/w", title: "Elsewhere", link: "https://github.com/x" },
  ];
  const cards = read(harvest([course({ topics: [{ ...course().topics[0], items }] })]));
  const index = cardIndex(cards);

  it("reads a topic's items and a lab's steps with a tutors.dev page; a harvest from before them has none", () => {
    expect(index.map((entry) => cardLine(entry))).toEqual([
      "Course: Web Development",
      "Topic: Git, from Web Development",
      "Lab: Branching, from Git in Web Development",
      "Lab step: Merge, from Branching in Web Development",
      "Video: Demo, from Git in Web Development",
    ]);
    expect(read(harvest([course()])).courses[0].topics[0].items).toEqual([]);
  });

  it("counts each size and finds only the size chosen", () => {
    expect(cardCountsLine(cardCounts(index))).toBe("1 courses, 1 topics, 2 talks, labs and notes, and 1 lab steps");
    expect(findCards(index, "git").map((entry) => entry.kind)).toEqual(["topic", "item", "item", "step"]);
    expect(findCards(index, "git", undefined, "step").map((entry) => entry.card.title)).toEqual(["Merge"]);
    expect(findCards(index, "lab").map((entry) => entry.card.title)).toEqual(["Branching"]);
  });

  it("names where each card comes from, and a step's link credits its lab with the lab's icon", () => {
    expect(index.map(cardWhere)).toEqual([
      "Course by SETU",
      "Topic from Web Development",
      "Lab in Git, Web Development",
      "Lab step in Branching, Web Development",
      "Video in Git, Web Development",
    ]);
    expect(typeName("paneltalk")).toBe("Talk");
    expect(typeName("")).toBe("Item");
    const step = index[3];
    expect(cardLinkFiles(step)[0].content).toBe("# Merge\n\nA step of Branching in Web Development on Tutors.\n");
    expect(cardLinkFiles(index[4])[0].content).toBe("# Demo\n\nWatch it. A video from Git in Web Development on Tutors.\n");
  });
});
