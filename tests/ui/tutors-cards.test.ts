import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import axe from "axe-core";
import NodeDetail from "../../src/ui/components/NodeDetail.svelte";
import TutorsCardShelf from "../../src/ui/components/TutorsCardShelf.svelte";
import type { MapNode } from "../../src/domain/course-map.ts";
import type { TopicCards, WeekLibrary } from "../../src/ui/components/node-detail-props.ts";
import { readTutorsCards, type TutorsCards } from "../../src/domain/tutors-cards.ts";
import { SAMPLE_TUTORS_CARDS } from "../../src/adapters/tutors-cards/memory/sample-cards.ts";

const node = (path: string, kind: string, title: string, children: MapNode[] = []): MapNode => ({
  path,
  name: path.slice(path.lastIndexOf("/") + 1),
  title,
  kind,
  label: kind,
  unpublished: false,
  excluded: false,
  status: "ok",
  findings: [],
  children,
});
const week = node("topic-02", "topic", "Week 2");
const course = node("", "course", "Programming", [week]);
const arrange = () => ({
  root: course,
  places: [],
  proposal: null,
  onArrange: vi.fn(),
  onAccept: vi.fn(),
  onCancel: vi.fn(),
  onPropose: vi.fn(),
  details: vi.fn(async () => ({ title: "Programming", credits: "", start: null, weeks: 1 })),
  planDetails: vi.fn(),
  cardPicture: vi.fn(async () => ({ kind: "usual" as const })),
  planPicture: vi.fn(),
});
const base = { pending: null, onFix: vi.fn(), onAccept: vi.fn(), onCancel: vi.fn() };

const sample = (readTutorsCards(SAMPLE_TUTORS_CARDS) as { ok: true; cards: TutorsCards }).cards;
const withCards = (read: TopicCards["read"]): WeekLibrary => ({
  folders: vi.fn(async () => []),
  remembered: vi.fn(async () => null),
  look: vi.fn(),
  plan: vi.fn(),
  apply: vi.fn(async () => true),
  cards: { read, plan: vi.fn(async () => ({ ok: true as const, folder: "topic-02/web-01-git", plan: { id: "p", summary: "Add a link", ops: [] } })) },
});

async function violations(): Promise<string[]> {
  const result = await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, rules: { "color-contrast": { enabled: false } } });
  return result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

describe("Add a card from Tutors on a topic (STU-0500 to STU-0504, STU-0510)", () => {
  it("searches the Tutors cards by name and adds one to the topic as a link at once", async () => {
    const library = withCards(vi.fn(async () => ({ ok: true as const, cards: sample })));
    render(NodeDetail, { ...base, node: week, arrange: arrange(), library });
    await fireEvent.click(screen.getByRole("button", { name: "Add a card from Tutors" }));
    const search = await screen.findByLabelText("Search Tutors cards by name");
    expect(screen.getByText("2 courses, 3 topics, 2 talks, labs and notes, and 2 lab steps on Tutors.")).toBeTruthy();
    await fireEvent.input(search, { target: { value: "git" } });
    expect(screen.getByText("Git and GitHub")).toBeTruthy();
    expect(screen.getByText("Topic from Full Stack Web Development")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Add Git and GitHub to this topic" }));
    await waitFor(() => expect(library.apply).toHaveBeenCalledWith({ id: "p", summary: "Add a link", ops: [] }));
    expect(library.cards!.plan).toHaveBeenCalledWith("topic-02", expect.objectContaining({ kind: "topic" }));
    expect(await screen.findByText("Added a link to Git and GitHub in Week 2. Students open it on Tutors. To take it out again, open Changes.")).toBeTruthy();
    expect(await violations()).toEqual([]);
  });

  it("says when the cards can't be reached, and reads them again on Try again", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, problem: "Studio couldn't reach the Tutors cards. Check this computer is online, then try again." })
      .mockResolvedValueOnce({ ok: true, cards: sample });
    render(NodeDetail, { ...base, node: week, arrange: arrange(), library: withCards(read) });
    await fireEvent.click(screen.getByRole("button", { name: "Add a card from Tutors" }));
    expect(await screen.findByText("Studio couldn't reach the Tutors cards. Check this computer is online, then try again.")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Search Tutors cards by name")).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("isn't on the course home, or where there are no cards", () => {
    render(NodeDetail, { ...base, node: course, arrange: arrange(), library: withCards(vi.fn()) });
    expect(screen.queryByRole("button", { name: "Add a card from Tutors" })).toBeNull();
  });
});

describe("Tutors cards in Your library (STU-0506, STU-0507)", () => {
  const into = (cards = vi.fn(async () => ({ ok: true as const, folder: "topic-02/web-01-git", plan: { id: "q", summary: "Add a link", ops: [] } }))) => ({
    name: "Programming",
    map: course,
    plan: vi.fn(),
    accept: vi.fn(async () => true),
    cards,
  });

  it("shows the most visited courses' cards, finds topics by name, and adds one to the topic chosen", async () => {
    const open = into();
    render(TutorsCardShelf, { read: vi.fn(async () => ({ ok: true as const, cards: sample })), into: open });
    expect(await screen.findByRole("heading", { name: "Tutors cards" })).toBeTruthy();
    await screen.findByLabelText("Search Tutors cards by name");
    const titles = () => screen.getAllByRole("listitem").map((item) => item.querySelector(".title")?.textContent);
    expect(titles()).toEqual(["Full Stack Web Development", "Introduction to Databases"]);
    // Granularity (STU-0510, STU-0511): a size chosen shows only cards of that size.
    await fireEvent.change(screen.getByRole("combobox", { name: "Card size" }), { target: { value: "step" } });
    expect(titles()).toEqual(["Set up Postgres", "Inner joins"]);
    expect(screen.getAllByText("Lab step in Joins in practice, Introduction to Databases")).toHaveLength(2);
    await fireEvent.input(screen.getByLabelText("Search Tutors cards by name"), { target: { value: "sql" } });
    expect(titles()).toEqual(["Set up Postgres", "Inner joins"]);
    await fireEvent.change(screen.getByRole("combobox", { name: "Card size" }), { target: { value: "topic" } });
    expect(titles()).toEqual(["SQL queries"]);
    expect(screen.getByRole("combobox", { name: "Topic for SQL queries" })).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Add SQL queries to the chosen topic" }));
    await waitFor(() => expect(open.accept).toHaveBeenCalledWith({ id: "q", summary: "Add a link", ops: [] }));
    expect(open.cards).toHaveBeenCalledWith("topic-02", expect.objectContaining({ kind: "topic" }));
    expect(await screen.findByText("Added a link to SQL queries in Week 2 of Programming. To take it out again, open Changes.")).toBeTruthy();
    expect(await violations()).toEqual([]);
  });

  it("with no course open, says to open one and offers no Add", async () => {
    render(TutorsCardShelf, { read: vi.fn(async () => ({ ok: true as const, cards: sample })) });
    expect(await screen.findByText("Open a course to add cards to its topics.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /to the chosen topic/ })).toBeNull();
  });
});
