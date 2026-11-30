import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import LabNamesSection from "../../src/ui/components/LabNamesSection.svelte";
import Check from "../../src/ui/components/Check.svelte";
import type { Plan } from "../../src/domain/plan.ts";

const plan: Plan = {
  id: "plan-1",
  summary: "Rename 2 labs to Tutors' book-… folders",
  ops: [
    { op: "move", from: "topic-01/lab-01", to: "topic-01/book-01" },
    { op: "move", from: "topic-02/lab-01-arrays", to: "topic-02/book-01-arrays" },
  ],
};

describe("labs in lab-… folders (STU-0457, STU-0458)", () => {
  it("Settings lists each rename and applies the plan only when the lecturer accepts it", async () => {
    const accept = vi.fn(async () => true);
    render(LabNamesSection, { name: "Java", plan: async () => ({ ok: true as const, plan, notes: [], select: "" }), accept });
    expect(await screen.findByText("topic-01/lab-01 becomes topic-01/book-01")).toBeTruthy();
    expect(screen.getByText("topic-02/lab-01-arrays becomes topic-02/book-01-arrays")).toBeTruthy();
    expect(accept).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: "Rename them to book-…" }));
    expect(accept).toHaveBeenCalledWith(plan);
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Done: Rename 2 labs to Tutors' book-… folders.");
  });

  it("Settings shows nothing when every lab is already book-…", async () => {
    const { container } = render(LabNamesSection, { name: "Java", plan: async () => ({ ok: false as const, message: "" }), accept: vi.fn() });
    await Promise.resolve();
    expect(container.querySelector("fieldset")).toBeNull();
  });

  it("Check offers the rename, and opens its plan before anything changes", async () => {
    const onApply = vi.fn();
    render(Check, {
      findings: [],
      advanced: true,
      placeOf: (path: string) => path,
      handOff: null,
      plans: { planFixAll: vi.fn(async () => null), planLabNames: vi.fn(async () => ({ ok: true as const, plan, notes: [], select: "" })) },
      onApply,
      onSelect: vi.fn(),
      onPublish: vi.fn(),
      onClose: vi.fn(),
    });
    await fireEvent.click(await screen.findByRole("button", { name: "Rename them to book-…" }));
    expect(screen.getByRole("dialog", { name: "Before anything changes" })).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();
  });
});
