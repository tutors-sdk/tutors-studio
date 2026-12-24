import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import TutorLimits from "../../src/ui/components/TutorLimits.svelte";
import type { TutorView } from "../../src/application/ports/authoring.ts";

const levels = [
  { id: "first-year", depth: "hint" as const },
  { id: "final-year", depth: "explanation" as const },
];
const on: TutorView = {
  state: "on",
  levels,
  policy: { level: "first-year", hints: "reviewed", rules: [] },
  limit: { hints: "reviewed", depth: "hint", from: [] },
  above: { hints: "reviewed", depth: "hint", from: [] },
  own: {},
  steps: [],
};

function show(view: TutorView | null, path = "") {
  const tutor = { read: vi.fn().mockResolvedValue(view), plan: vi.fn(), planLimit: vi.fn() };
  const onPropose = vi.fn();
  render(TutorLimits, { tutor, path, reading: {}, onPropose });
  return { tutor, onPropose };
}
const optionsOf = (name: string) => [...(screen.getByLabelText(name) as HTMLSelectElement).options].map((option) => option.textContent);

describe("the AI tutor on the course home", () => {
  it("is off until the lecturer chooses a level, and starts with answers they approve", async () => {
    const { tutor, onPropose } = show({ state: "off", levels });
    const level = await screen.findByLabelText("Who the course is for");
    expect((level as HTMLSelectElement).value).toBe("");
    await fireEvent.change(level, { target: { value: "first-year" } });
    await fireEvent.click(screen.getByRole("button", { name: "Save what the tutor may do" }));
    expect(tutor.plan).toHaveBeenCalledWith({ level: "first-year", hints: "reviewed" });
    expect(onPropose).toHaveBeenCalledOnce();
  });

  it("takes the tutor off the course", async () => {
    const { tutor } = show(on);
    await waitFor(() => expect((screen.getByLabelText("Who the course is for") as HTMLSelectElement).value).toBe("first-year"));
    await fireEvent.change(screen.getByLabelText("Who the course is for"), { target: { value: "" } });
    await fireEvent.click(screen.getByRole("button", { name: "Save what the tutor may do" }));
    expect(tutor.plan).toHaveBeenCalledWith(null);
  });

  it("says why a file can't be read", async () => {
    show({ state: "unreadable", levels, message: "Studio can't read ai.yaml: hints" });
    expect(await screen.findByText("Studio can't read ai.yaml: hints")).toBeTruthy();
  });
});

describe("the AI tutor at one place", () => {
  it("says what applies here, and offers nothing wider", async () => {
    show(on, "topic-01");
    expect(await screen.findByText("Here: You approve each answer first; give a hint at most.")).toBeTruthy();
    expect(optionsOf("What happens to an answer")).toEqual(["Same as above it (you approve each answer first)", "No AI answers", "You approve each answer first"]);
    expect(optionsOf("How much it may give away")).not.toContain("Explain the idea");
  });

  it("marks the steps that hold a solution", async () => {
    const steps = [
      { file: "01.Loops.md", title: "Loops", solution: false },
      { file: "02.Answers.md", title: "Answers", solution: false },
    ];
    const { tutor } = show({ ...on, steps }, "topic-01/lab-01");
    await fireEvent.click(await screen.findByRole("checkbox", { name: "Answers" }));
    await fireEvent.click(screen.getByRole("button", { name: "Save what the tutor may do" }));
    expect(tutor.planLimit).toHaveBeenCalledWith("topic-01/lab-01", { hints: undefined, depth: undefined, solutions: ["02.Answers.md"] });
  });

  it("isn't there for a course with no tutor", async () => {
    const { tutor } = show({ state: "off", levels }, "topic-01");
    await waitFor(() => expect(tutor.read).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "The AI tutor" })).toBeNull();
  });
});
