import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import axe from "axe-core";
import NodeDetail from "../../src/ui/components/NodeDetail.svelte";
import type { MapNode } from "../../src/domain/course-map.ts";
import type { Library, LibraryCourse } from "../../src/domain/library.ts";
import type { WeekLibrary } from "../../src/ui/components/node-detail-props.ts";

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

const webDev: LibraryCourse = {
  library: "Teaching",
  path: "web-dev",
  title: "Web Development",
  group: "ready",
  errors: 0,
  warnings: 0,
  items: [
    { path: "topic-01", kind: "topic", title: "Git basics" },
    { path: "topic-01/lab-01", kind: "lab", title: "Git setup" },
    { path: "topic-01/talk-01", kind: "talk", title: "Version control" },
  ],
};
const found: Library = { courses: [webDev], unread: [] };
const weekLibrary = (remembered: Library | null): WeekLibrary => ({
  folders: vi.fn(async () => ["Teaching"]),
  remembered: vi.fn(async () => remembered),
  look: vi.fn(async (progress: (line: string) => void) => (progress("Looking in Teaching: 3 folders so far, 1 course found"), found)),
  plan: vi.fn(async () => ({ ok: true as const, plan: { id: "p", summary: "Copy 1 item", ops: [] }, notes: ["Studio copies each item"] })),
  apply: vi.fn(async () => true),
});

async function violations(): Promise<string[]> {
  const result = await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, rules: { "color-contrast": { enabled: false } } });
  return result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

describe("Add from your library on a week (STU-0445 to STU-0448)", () => {
  it("searches the library by name and proposes copying a find into the week", async () => {
    const library = weekLibrary(found);
    const planned = arrange();
    render(NodeDetail, { ...base, node: week, arrange: planned, library });
    await fireEvent.click(screen.getByRole("button", { name: "Add from your library" }));
    const search = await screen.findByLabelText("Search your library by name");
    expect(screen.getByText("3 topics and items in 1 course.")).toBeTruthy();
    await fireEvent.input(search, { target: { value: "git set" } });
    expect(screen.getByText("Lab: Git setup")).toBeTruthy();
    expect(screen.getByText("Git basics, Web Development")).toBeTruthy();
    expect(screen.getByText("1 match.")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Add Git setup from Web Development to this topic" }));
    expect(library.plan).toHaveBeenCalledWith([
      { course: { library: "Teaching", path: "web-dev", title: "Web Development", entry: undefined }, item: webDev.items[1], into: "topic-02" },
    ]);
    // One press copies and saves; Changes can put it back (STU-0460).
    await waitFor(() => expect(library.apply).toHaveBeenCalledWith({ id: "p", summary: "Copy 1 item", ops: [] }));
    expect(await screen.findByText("Copied Git setup from Web Development into Week 2. To take it out again, open Changes.")).toBeTruthy();
    expect(planned.onPropose).not.toHaveBeenCalled();
    expect(await violations()).toEqual([]);
  });

  it("offers to look through a library Studio has never looked through", async () => {
    const library = weekLibrary(null);
    render(NodeDetail, { ...base, node: week, arrange: arrange(), library });
    await fireEvent.click(screen.getByRole("button", { name: "Add from your library" }));
    expect(await screen.findByText("Studio hasn't looked through your library folders yet.")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Look through my library" }));
    await waitFor(() => expect(screen.getByLabelText("Search your library by name")).toBeTruthy());
    expect(library.look).toHaveBeenCalled();
  });

  it("isn't on the course home or without a library", () => {
    render(NodeDetail, { ...base, node: course, arrange: arrange(), library: weekLibrary(found) });
    expect(screen.queryByRole("button", { name: "Add from your library" })).toBeNull();
  });
});
