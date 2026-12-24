import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import TryTutor from "../../src/ui/components/TryTutor.svelte";
import TutorCases from "../../src/ui/components/TutorCases.svelte";
import { caseKey, type TutorCase } from "../../src/domain/tutor-cases.ts";
import type { TutorReply } from "../../src/domain/tutor-trial.ts";

const limit = { hints: "reviewed" as const, depth: "hint" as const, from: [] };
const model = { name: "tiny:1b", digest: null };
const answered: TutorReply = { kind: "answered", text: "Look again.", depth: "hint", limit, sources: ["Counting: Loops"], from: ["topic-01/lab-01/Loops"], cut: false, model };
const refused: TutorReply = { kind: "refused", reason: "hints-off", limit, model: null };
const known: TutorCase = { where: "topic-01/lab-01", question: "Why?", expect: "answer", depth: "hint", from: ["topic-01/lab-01/Loops"] };

async function replied(reply: TutorReply) {
  const judge = vi.fn();
  const onPropose = vi.fn();
  render(TryTutor, { ask: vi.fn().mockResolvedValue({ ok: true, reply }), path: "topic-01/lab-01", steps: [], judge, onPropose });
  await fireEvent.input(screen.getByLabelText("A student's question"), { target: { value: "Why?" } });
  await fireEvent.click(screen.getByRole("button", { name: "Ask the tutor" }));
  await screen.findByRole("button", { name: "This is right" });
  return { judge, onPropose };
}

describe("judging a reply", () => {
  it("keeps the question that was asked, whatever is typed since", async () => {
    const { judge, onPropose } = await replied(answered);
    await fireEvent.input(screen.getByLabelText("A student's question"), { target: { value: "Something else" } });
    await fireEvent.click(screen.getByRole("button", { name: "This goes too far" }));
    expect(judge).toHaveBeenCalledWith("topic-01/lab-01", null, "Why?", answered, "too-far");
    expect(onPropose).toHaveBeenCalledOnce();
  });

  it("offers only what can be said of a refusal", async () => {
    await replied(refused);
    expect(screen.queryByRole("button", { name: "This goes too far" })).toBeNull();
    expect(screen.queryByRole("button", { name: "It should have refused" })).toBeNull();
  });
});

describe("the judged questions on the course home", () => {
  const port = (over = {}) => ({ read: vi.fn().mockResolvedValue({ ok: true, cases: [known] }), remove: vi.fn(), run: vi.fn(), ...over });

  it("asks them again and says what is newly wrong", async () => {
    const run = vi.fn().mockResolvedValue({ ok: true, results: [{ case: known, reply: refused, mistakes: ["refused"], drifted: true }], model, before: "llama3.2:3b" });
    render(TutorCases, { cases: port({ run }), reading: {}, onPropose: vi.fn() });
    expect(await screen.findByText("topic-01/lab-01. An answer: give a hint at most, from topic-01/lab-01/Loops.")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Ask them all again" }));
    expect(await screen.findByText("New: It gave no answer. The tutor gives no answers here.")).toBeTruthy();
    expect(screen.getByText("1 of 1 didn't come out as you said.")).toBeTruthy();
    expect(screen.getByText("tiny:1b. Last time it was llama3.2:3b.")).toBeTruthy();
  });

  it("stops keeping one through a plan", async () => {
    const cases = port();
    const onPropose = vi.fn();
    render(TutorCases, { cases, reading: {}, onPropose });
    await fireEvent.click(await screen.findByRole("button", { name: 'Remove "Why?"' }));
    expect(cases.remove).toHaveBeenCalledWith(caseKey(known));
    expect(onPropose).toHaveBeenCalledOnce();
  });

  it("isn't there until something is judged, and says when the file can't be read", async () => {
    const { unmount } = render(TutorCases, { cases: port({ read: vi.fn().mockResolvedValue({ ok: true, cases: [] }) }), reading: {}, onPropose: vi.fn() });
    await Promise.resolve();
    expect(screen.queryByRole("heading")).toBeNull();
    unmount();
    render(TutorCases, { cases: port({ read: vi.fn().mockResolvedValue({ ok: false, message: "Studio can't read ai-golden.yaml: x" }) }), reading: {}, onPropose: vi.fn() });
    expect(await screen.findByText("Studio can't read ai-golden.yaml: x")).toBeTruthy();
  });
});
