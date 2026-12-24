import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import TryTutor from "../../src/ui/components/TryTutor.svelte";
import type { TutorTrial } from "../../src/application/ports/authoring.ts";

const steps = [{ file: "01.Loops.md", title: "Loops" }];
const limit = { hints: "reviewed" as const, depth: "hint" as const, from: [] };
const model = { name: "llama3.2:3b", digest: `sha256:a80c4f17acd5${"0".repeat(52)}` };

async function asked(trial: TutorTrial) {
  const ask = vi.fn().mockResolvedValue(trial);
  render(TryTutor, { ask, path: "topic-01/lab-01", steps });
  await fireEvent.input(screen.getByLabelText("A student's question"), { target: { value: "Why?" } });
  await fireEvent.change(screen.getByLabelText("Where the student is"), { target: { value: "01.Loops.md" } });
  await fireEvent.click(screen.getByRole("button", { name: "Ask the tutor" }));
  return ask;
}

describe("trying the tutor", () => {
  it("shows the answer, where it came from, the limit and the model", async () => {
    const ask = await asked({
      ok: true,
      reply: { kind: "answered", text: "Look at the condition.", depth: "hint", limit, sources: ["Counting: Loops"], from: ["topic-01/lab-01/Loops"], cut: false, model },
    });
    expect(ask).toHaveBeenCalledWith("topic-01/lab-01", "01.Loops.md", "Why?", expect.any(Function));
    expect(await screen.findByText("Look at the condition.")).toBeTruthy();
    expect(screen.getByText("From Counting: Loops.")).toBeTruthy();
    expect(screen.getByText("You approve each answer first; give a hint at most.")).toBeTruthy();
    expect(screen.getByText(/^llama3\.2:3b \(a80c4f17acd5\)\./)).toBeTruthy();
  });

  it("says why there is no answer", async () => {
    await asked({ ok: true, reply: { kind: "refused", reason: "solution-disclosed", limit, model } });
    expect(await screen.findByText("No answer. The answer gave away part of a solution, so it was stopped.")).toBeTruthy();
  });

  it("says why it couldn't be asked, with what Tutors printed", async () => {
    await asked({ ok: false, reason: "The generator stopped.", detail: "line 12" });
    expect(await screen.findByText("The generator stopped.")).toBeTruthy();
    expect(screen.getByText("line 12")).toBeTruthy();
  });

  it("asks nothing until there is a question", () => {
    render(TryTutor, { ask: vi.fn(), path: "", steps: [] });
    expect((screen.getByRole("button", { name: "Ask the tutor" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText("Where the student is")).toBeNull();
  });
});
