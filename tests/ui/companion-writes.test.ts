import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import Companion from "../../src/ui/components/Companion.svelte";
import type { QueuedTask } from "../../src/application/companion/work-queue.ts";
import { WRITE_NEEDS_ASSISTANT } from "../../src/domain/page-writing.ts";
import type { TaskPlace } from "../../src/domain/work-queue.ts";

// jsdom lays nothing out, so it has no scrolling.
Element.prototype.scrollTo ??= () => undefined;

const queue = (tasks: QueuedTask[] = [], here = true) => ({
  tasks,
  ask: vi.fn(),
  write: vi.fn(),
  cancel: vi.fn(),
  clear: vi.fn(),
  here: () => here,
  goTo: vi.fn(),
  fresh: 0,
  seeAll: vi.fn(),
  shown: false,
  show: vi.fn(),
  others: 0,
});
const base = {
  moment: null,
  hidden: false,
  assistantName: "Claude",
  canGo: () => true,
  onGo: vi.fn(),
  onDismiss: vi.fn(),
  onHide: vi.fn(),
};
const FLEXBOX: TaskPlace = {
  courseKey: "/courses/web",
  course: "Web Development 2",
  path: "topic-02/talk-01",
  where: "Writing a page",
  trail: ["Week 2: Layout", "Flexbox"],
  page: { path: "topic-02/talk-01/talk.md", title: "Flexbox", editor: "writing" },
};
const task = (id: number, state: QueuedTask["state"], more: Partial<QueuedTask> = {}): QueuedTask => ({
  id,
  kind: "write",
  request: `Task ${id}`,
  place: FLEXBOX,
  state,
  answer: null,
  markdown: null,
  said: "",
  ...more,
});
const openHelper = () => fireEvent.click(screen.getByRole("button", { name: "Ask the helper a question" }));

describe("the helper with a page open in an editor (ADR 0075)", () => {
  it("offers to write into the page, and Ask still asks (STU-0388, STU-0389)", async () => {
    const work = queue();
    render(Companion, { ...base, queue: work, page: { title: "Flexbox", needs: null } });
    await openHelper();
    expect(screen.getByRole("heading", { name: "What should I write in Flexbox?" })).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Fill in each heading" }));
    expect(work.write).toHaveBeenCalledWith("Fill in each heading");
    await fireEvent.input(screen.getByLabelText("What to write, or a question"), { target: { value: "Is this clear?" } });
    await fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(work.ask).toHaveBeenCalledWith("Is this clear?");
  });

  it("offers no writing, and says where to choose an assistant, while none is chosen (STU-0392)", async () => {
    render(Companion, { ...base, assistantName: null, queue: queue(), page: { title: "Flexbox", needs: WRITE_NEEDS_ASSISTANT } });
    await openHelper();
    expect(screen.getByText(WRITE_NEEDS_ASSISTANT)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Write it in the page" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Fill in each heading" })).toBeNull();
  });
});

describe("the helper's queue (ADR 0076)", () => {
  it("lets the lecturer ask again while earlier work is still going (STU-0396)", async () => {
    const work = queue([task(1, "working")]);
    render(Companion, { ...base, queue: work, page: { title: "Flexbox", needs: null } });
    await openHelper();
    await fireEvent.input(screen.getByLabelText("What to write, or a question"), { target: { value: "Add a summary" } });
    const write = screen.getByRole("button", { name: "Write it in the page" }) as HTMLButtonElement;
    expect(write.disabled).toBe(false);
    await fireEvent.click(write);
    expect(work.write).toHaveBeenCalledWith("Add a summary");
  });

  it("shows each task with where it was asked and how it stands, and the count on the closed helper (STU-0399)", async () => {
    const tasks = [task(1, "working"), task(2, "waiting"), task(3, "ready")];
    render(Companion, { ...base, queue: queue(tasks, false) });
    expect(screen.getByRole("button", { name: "Your queue: 1 working, 1 waiting, 1 ready to put in. Show the work queue" })).toBeTruthy();
    await openHelper();
    expect(screen.getByText("Your queue: 1 working, 1 waiting, 1 ready to put in")).toBeTruthy();
    expect(screen.getAllByText("Writing in Web Development 2 › Week 2: Layout › Flexbox")).toHaveLength(3);
    expect(screen.getByText("Working on it…")).toBeTruthy();
    expect(screen.getByText("Waiting, 1 ahead of it")).toBeTruthy();
    expect(screen.getByText("Written. It goes into the page when you open it.")).toBeTruthy();
  });

  it("takes a waiting task out, and goes back to where a task was asked (STU-0402, STU-0405)", async () => {
    const work = queue([task(1, "working"), task(2, "waiting"), task(3, "ready")], false);
    render(Companion, { ...base, queue: work });
    await openHelper();
    await fireEvent.click(screen.getByRole("button", { name: "Take it out of the queue" }));
    expect(work.cancel).toHaveBeenCalledWith(2);
    await fireEvent.click(screen.getByRole("button", { name: "Go there and put it in" }));
    expect(work.goTo).toHaveBeenCalledWith(work.tasks[2]);
  });

  it("offers the writing to copy when it couldn't go in (STU-0403)", async () => {
    render(Companion, { ...base, queue: queue([task(1, "failed", { said: "The words you selected …", markdown: "Flexbox lays out a row." })]) });
    await openHelper();
    expect(screen.getByText("Flexbox lays out a row.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy the writing" })).toBeTruthy();
  });
});
