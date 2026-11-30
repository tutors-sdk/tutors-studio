import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import QueuePanel from "../../src/ui/components/QueuePanel.svelte";
import NavBar from "../../src/ui/components/NavBar.svelte";
import type { QueuedTask } from "../../src/application/companion/work-queue.ts";
import type { TaskPlace } from "../../src/domain/work-queue.ts";

const place: TaskPlace = { courseKey: "/web", course: "Web", path: "topic-02", where: "Week 2", trail: ["Week 2"], page: null };
const task = (id: number, state: QueuedTask["state"], request = `Task ${id}`): QueuedTask => ({ id, kind: "ask", request, place, state, answer: null, markdown: null, said: "" });
const panel = (tasks: QueuedTask[]) => ({
  tasks,
  here: () => false,
  canGo: () => true,
  onGo: vi.fn(),
  onGoTo: vi.fn(),
  onCancel: vi.fn(),
  onClear: vi.fn(),
  onSeen: vi.fn(),
  onClose: vi.fn(),
});

describe("the work queue's side panel (STU-0433, STU-0436)", () => {
  it("lists what is going on first, then what finished, newest first", () => {
    const props = panel([task(1, "done", "Oldest"), task(2, "working", "Writing"), task(3, "done", "Newest"), task(4, "waiting", "Next")]);
    render(QueuePanel, props);
    expect(screen.getByRole("complementary", { name: "Work queue" })).toBeTruthy();
    expect(screen.getByText("1 working, 1 waiting")).toBeTruthy();
    const going = within(screen.getByRole("region", { name: "Now and next" })).getAllByRole("article");
    expect(going.map((each) => each.getAttribute("aria-label"))).toEqual(["Writing", "Next"]);
    const finished = within(screen.getByRole("region", { name: "Finished" })).getAllByRole("article");
    expect(finished.map((each) => each.getAttribute("aria-label"))).toEqual(["Newest", "Oldest"]);
    expect(props.onSeen).toHaveBeenCalled();
  });

  it("says when other AI buttons' requests wait in the one lane too (STU-0437)", () => {
    render(QueuePanel, { ...panel([task(1, "working")]), others: 1 });
    expect(screen.getByText(/1 request from another AI button is in line too/)).toBeTruthy();
  });

  it("says what it is for while empty, and closes", async () => {
    const props = panel([]);
    render(QueuePanel, props);
    expect(screen.getByText(/each request waits here with the place you asked from/)).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(props.onClose).toHaveBeenCalled();
  });
});

describe("the Work queue button (STU-0433, STU-0434)", () => {
  const nav = { canBack: false, onBack: vi.fn(), onHome: vi.fn() };
  it("counts the work and opens the panel", async () => {
    const show = vi.fn();
    render(NavBar, { ...nav, queue: { tasks: [{ state: "working" }, { state: "waiting" }, { state: "done" }], fresh: 1, shown: false, show } });
    const button = screen.getByRole("button", { name: /Work queue/ });
    expect(button.textContent).toContain("1 working, 1 waiting, 1 finished");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await fireEvent.click(button);
    expect(show).toHaveBeenCalledWith(true);
  });

  it("isn't there while AI assistance is off", () => {
    render(NavBar, nav);
    expect(screen.queryByRole("button", { name: /Work queue/ })).toBeNull();
  });
});
