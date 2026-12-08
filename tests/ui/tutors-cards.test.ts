import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import axe from "axe-core";
import NodeDetail from "../../src/ui/components/NodeDetail.svelte";
import TutorsCardShelf from "../../src/ui/components/TutorsCardShelf.svelte";
import TutorsCardPicks from "../../src/ui/components/TutorsCardPicks.svelte";
import type { MapNode } from "../../src/domain/course-map.ts";
import type { TopicCards, WeekLibrary } from "../../src/ui/components/node-detail-props.ts";
import { cardIndex, findCards, readTutorsCards, type CardPick, type TutorsCards } from "../../src/domain/tutors-cards.ts";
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
  cards: {
    read,
    plan: vi.fn(async () => ({ ok: true as const, folder: "topic-02", plan: { id: "p", summary: "Copy 1 item", ops: [] }, missing: ["talk-1-git/git.pdf"] })),
  },
});

async function violations(): Promise<string[]> {
  const result = await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, rules: { "color-contrast": { enabled: false } } });
  return result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

describe("Add a card from Tutors on a topic (STU-0500, STU-0501, STU-0504, STU-0510, STU-0516, STU-0518)", () => {
  it("searches the Tutors cards by name and copies one into the topic at once, naming a file it couldn't download", async () => {
    const library = withCards(vi.fn(async () => ({ ok: true as const, cards: sample })));
    render(NodeDetail, { ...base, node: week, arrange: arrange(), library });
    await fireEvent.click(screen.getByRole("button", { name: "Add a card from Tutors" }));
    const search = await screen.findByLabelText("Search Tutors cards by name");
    expect(screen.getByText("2 courses, 3 topics, 2 talks, labs and notes, and 2 lab steps on Tutors.")).toBeTruthy();
    await fireEvent.input(search, { target: { value: "git" } });
    expect(screen.getByText("Git and GitHub")).toBeTruthy();
    expect(screen.getByText("Topic from Full Stack Web Development")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Add Git and GitHub to this topic" }));
    await waitFor(() => expect(library.apply).toHaveBeenCalledWith({ id: "p", summary: "Copy 1 item", ops: [] }));
    expect(library.cards!.plan).toHaveBeenCalledWith("topic-02", expect.objectContaining({ kind: "topic" }));
    expect(
      await screen.findByText(
        "Copied Git and GitHub into Week 2. Studio couldn't download talk-1-git/git.pdf, so the copy is without it. It is yours to change now. To take it out again, open Changes.",
      ),
    ).toBeTruthy();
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

describe("Tutors cards in Your library (STU-0506, STU-0513 to STU-0515)", () => {
  const two = node("topic-01", "topic", "Week 1");
  const map = node("", "course", "Programming", [two, week]);
  const into = (cards = vi.fn(async () => ({ ok: true as const, folder: "topic-01", plan: { id: "q", summary: "Copy 1 item", ops: [] }, missing: [] as string[] }))) => ({
    name: "Programming",
    map,
    plan: vi.fn(),
    accept: vi.fn(async () => true),
    cards,
  });
  const index = cardIndex(sample);

  it("shows the most visited courses' cards at any size, and Pick puts a card among the picks and takes it out again", async () => {
    const shelf = render(TutorsCardShelf, { read: vi.fn(async () => ({ ok: true as const, cards: sample })), into: into(), picks: [] as CardPick[] });
    expect(await screen.findByRole("heading", { name: "Tutors cards" })).toBeTruthy();
    await screen.findByLabelText("Search Tutors cards by name");
    const titles = () => screen.getAllByRole("listitem").map((item) => item.querySelector(".title")?.textContent);
    expect(titles()).toEqual(["Full Stack Web Development", "Introduction to Databases"]);
    // A whole course is too big for one card (STU-0519): its topics, talks and labs are picked instead.
    expect(screen.queryByRole("button", { name: "Pick Full Stack Web Development for Programming" })).toBeNull();
    // Granularity (STU-0510, STU-0511): a size chosen shows only cards of that size.
    await fireEvent.change(screen.getByRole("combobox", { name: "Card size" }), { target: { value: "step" } });
    expect(titles()).toEqual(["Set up Postgres", "Inner joins"]);
    expect(screen.getAllByText("Lab step in Joins in practice, Introduction to Databases")).toHaveLength(2);
    await fireEvent.change(screen.getByRole("combobox", { name: "Card size" }), { target: { value: "topic" } });
    await fireEvent.input(screen.getByLabelText("Search Tutors cards by name"), { target: { value: "sql" } });
    expect(titles()).toEqual(["SQL queries"]);
    const pick = screen.getByRole("button", { name: "Pick SQL queries for Programming" });
    expect(pick.getAttribute("aria-pressed")).toBe("false");
    await fireEvent.click(pick);
    expect(pick.getAttribute("aria-pressed")).toBe("true");
    expect(pick.textContent).toBe("Picked");
    await fireEvent.click(pick);
    expect(pick.getAttribute("aria-pressed")).toBe("false");
    expect(await violations()).toEqual([]);
    shelf.unmount();
  });

  it("with no course open, says to open one and offers no Pick", async () => {
    render(TutorsCardShelf, { read: vi.fn(async () => ({ ok: true as const, cards: sample })) });
    expect(await screen.findByText("Open a course to pick cards for its topics.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Pick / })).toBeNull();
  });

  it("shows the picks on the left under the topic each is going to, moves and removes them, and adds them all", async () => {
    const open = into();
    const picks: CardPick[] = [
      { entry: findCards(index, "sql queries", 1, "topic")[0], topic: "topic-02" },
      { entry: findCards(index, "inner joins", 1, "step")[0], topic: "topic-01" },
      { entry: findCards(index, "relational", 1, "item")[0], topic: "topic-01" },
    ];
    render(TutorsCardPicks, { into: open, picks });
    expect(screen.getByRole("heading", { name: "Picked for Programming" })).toBeTruthy();
    const going = (topic: string) => [...screen.getByRole("list", { name: `Going to ${topic}` }).querySelectorAll(".title")].map((title) => title.textContent);
    expect(going("Week 1")).toEqual(["Inner joins", "Relational design"]);
    expect(going("Week 2")).toEqual(["SQL queries"]);
    await fireEvent.change(screen.getByRole("combobox", { name: "Topic for Relational design" }), { target: { value: "topic-02" } });
    expect(going("Week 2")).toEqual(["SQL queries", "Relational design"]);
    await fireEvent.click(screen.getByRole("button", { name: "Remove Inner joins" }));
    expect(screen.queryByRole("list", { name: "Going to Week 1" })).toBeNull();
    expect(await violations()).toEqual([]);
    await fireEvent.click(screen.getByRole("button", { name: "Add 2 cards to Programming" }));
    await waitFor(() => expect(open.accept).toHaveBeenCalledTimes(2));
    expect((open.cards.mock.calls as unknown as [string, { card: { title: string } }][]).map(([topic, entry]) => [topic, entry.card.title])).toEqual([
      ["topic-02", "SQL queries"],
      ["topic-02", "Relational design"],
    ]);
    expect(await screen.findByText("Added 2 cards to Programming: 2 in Week 2. To take them out again, open Changes.")).toBeTruthy();
    expect(screen.getByText(/Press Pick on a Tutors card/)).toBeTruthy();
  });

  it("stops at a card that can't be added, keeping it picked, and says what was added before it", async () => {
    const cards = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, folder: "topic-01", plan: { id: "a", summary: "Copy", ops: [] }, missing: ["img/x.png"] })
      .mockResolvedValueOnce({ ok: false, problem: "Full Stack Web Development is a whole course. Pick its topics, talks or labs instead." });
    const open = into(cards);
    render(TutorsCardPicks, {
      into: open,
      picks: [
        { entry: findCards(index, "relational", 1, "item")[0], topic: "topic-01" },
        { entry: findCards(index, "full stack", 1, "course")[0], topic: "topic-02" },
      ],
    });
    await fireEvent.click(screen.getByRole("button", { name: "Add 2 cards to Programming" }));
    expect(
      await screen.findByText(
        "Added 1 card to Programming: 1 in Week 1. Studio couldn't download img/x.png (Relational design), so the copies are without it. To take them out again, open Changes. Full Stack Web Development is a whole course. Pick its topics, talks or labs instead.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add 1 card to Programming" })).toBeTruthy();
  });
});
