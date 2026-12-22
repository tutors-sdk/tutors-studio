import { describe, expect, it } from "vitest";
import type { MapNode } from "../../src/domain/course-map.ts";
import {
  cardCounts,
  cardCountsLine,
  cardLine,
  cardTopics,
  cardIndex,
  cardsCount,
  cardWhere,
  cardCopy,
  CONTENT_SCHEMA,
  findCards,
  pickCard,
  picksAddedLine,
  picksByTopic,
  readCardContent,
  readTutorsCards,
  sameCard,
  type CardContent,
  typeName,
  type TutorsCards,
} from "../../src/domain/tutors-cards.ts";
import { SAMPLE_TUTORS_CARDS } from "../../src/adapters/tutors-cards/memory/sample-cards.ts";
import { SAMPLE_TUTORS_CONTENT } from "../../src/adapters/tutors-content/memory/sample-content.ts";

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

  it("records a licence a course names, for when licences are handled", () => {
    const [named, none] = read(harvest([course({ licence: "CC-BY-4.0" }), course({ id: "b" })])).courses;
    expect(named.reuse).toBe("licensed");
    expect(none.licence).toBeNull();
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

describe("the topics a card can go into (STU-0513)", () => {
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

  it("names where each card comes from", () => {
    expect(index.map(cardWhere)).toEqual([
      "Course by SETU",
      "Topic from Web Development",
      "Lab in Git, Web Development",
      "Lab step in Branching, Web Development",
      "Video in Git, Web Development",
    ]);
    expect(typeName("paneltalk")).toBe("Talk");
    expect(typeName("")).toBe("Item");
  });
});

describe("picking cards for a course (STU-0513 to STU-0515)", () => {
  const sample = read(SAMPLE_TUTORS_CARDS);
  const index = cardIndex(sample);
  const topics = [
    { path: "unit-1/topic-01", title: "Week 1" },
    { path: "unit-1/topic-02", title: "Week 2" },
  ];
  const sql = findCards(index, "sql", 1)[0];
  const git = findCards(index, "git", 1)[0];

  it("a pick goes to the first topic, and picking it again takes it out", () => {
    const picked = pickCard([], sql, topics);
    expect(picked).toEqual([{ entry: sql, topic: "unit-1/topic-01" }]);
    expect(pickCard(picked, findCards(index, "sql queries", 1)[0], topics)).toEqual([]);
    expect(pickCard([], sql, [])).toEqual([]);
    expect(sameCard(sql, git)).toBe(false);
  });

  it("groups picks under their topics in course order; a pick whose topic went goes to the first", () => {
    const grouped = picksByTopic(topics, [
      { entry: sql, topic: "unit-1/topic-02" },
      { entry: git, topic: "gone" },
    ]);
    expect(grouped.map((topic) => [topic.title, topic.picks.map((pick) => pick.entry.card.title)])).toEqual([
      ["Week 1", ["Git and GitHub"]],
      ["Week 2", ["SQL queries"]],
    ]);
    expect(picksByTopic([], [{ entry: sql, topic: "x" }])).toEqual([]);
  });

  it("says how many went into each topic", () => {
    expect(picksAddedLine("Mobile", [{ title: "Week 1" }])).toBe("Added 1 card to Mobile: 1 in Week 1.");
    expect(picksAddedLine("Mobile", [{ title: "Week 1" }, { title: "Week 1" }, { title: "Week 2" }, { title: "Week 3" }])).toBe(
      "Added 4 cards to Mobile: 2 in Week 1, 1 in Week 2 and 1 in Week 3.",
    );
  });
});

describe("a card's content (STU-0516, STU-0517)", () => {
  const index = cardIndex(read(SAMPLE_TUTORS_CARDS));
  const content = (readCardContent(SAMPLE_TUTORS_CONTENT["intro-databases"]) as { ok: true; content: CardContent }).content;

  it("reads a course's content, keeping only safe paths and a site to download from", () => {
    expect(content.origin).toBe("https://intro-databases.netlify.app");
    expect(content.assets).toContain("topic-01/joins-lab/img/orders.png");
    expect(readCardContent("nope")).toEqual({ ok: false, problem: "The card's content isn't JSON." });
    expect(readCardContent(JSON.stringify({ schema: "other", files: {} }))).toEqual({ ok: false, problem: "The card's content isn't tutors-card-content/1." });
    expect(readCardContent(JSON.stringify({ schema: CONTENT_SCHEMA, files: {}, origin: "http://x.org" }))).toMatchObject({ ok: false });
    const unsafe = readCardContent(
      JSON.stringify({
        schema: CONTENT_SCHEMA,
        id: "c",
        origin: "https://c.netlify.app",
        files: { "../x.md": "x", "a/b.md": "b", "c\\d.md": "d" },
        assets: ["a/../../e.png", "a/f.png", "a/b.md", 3],
      }),
    );
    expect(unsafe).toEqual({ ok: true, content: { id: "c", origin: "https://c.netlify.app", files: { "a/b.md": "b" }, assets: ["a/f.png"] } });
  });

  it("a topic brings its talks, labs and notes; a talk itself; a whole course nothing", () => {
    const topic = cardCopy(content, findCards(index, "sql queries", 1, "topic")[0])!;
    expect(topic).toMatchObject({ from: "topic-01", folder: "topic-01", kind: "topic", title: "SQL queries" });
    expect(Object.keys(topic.files).sort()).toEqual(["joins-lab/01.00.md", "joins-lab/02.01.md", "talk-1/talk.md", "topic.md"]);
    expect(topic.assets).toEqual(["talk-1/relational.pdf", "joins-lab/img/orders.png", "joins-lab/img/install.png"]);
    const talk = cardCopy(content, findCards(index, "relational", 1, "item")[0])!;
    expect(talk).toEqual({
      from: "topic-01/talk-1",
      folder: "topic-01/talk-1",
      kind: "talk",
      title: "Relational design",
      files: { "talk.md": "# Relational design\n\nTables, keys and normal forms.\n" },
      assets: ["relational.pdf"],
    });
    expect(cardCopy(content, findCards(index, "introduction", 1, "course")[0])).toBeNull();
  });

  it("a lab step becomes a lab of its own with the step and only the files it names", () => {
    const step = cardCopy(content, findCards(index, "inner joins", 1, "step")[0])!;
    expect(step).toEqual({
      from: "topic-01/joins-lab",
      folder: "topic-01/joins-lab-01",
      kind: "lab",
      title: "Inner joins",
      files: { "01.01.md": "# Inner joins\n\n![orders](img/orders.png)\n" },
      assets: ["img/orders.png"],
    });
    const none = cardCopy({ ...content, files: {} }, findCards(index, "inner joins", 1, "step")[0])!;
    expect(none.files).toEqual({});
  });
});
