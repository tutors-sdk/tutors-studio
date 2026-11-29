import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import Companion from "../../src/ui/components/Companion.svelte";
import { WRITE_NEEDS_ASSISTANT } from "../../src/domain/page-writing.ts";

// jsdom lays nothing out, so it has no scrolling.
Element.prototype.scrollTo ??= () => undefined;

const base = {
  moment: null,
  hidden: false,
  assistantName: "Claude",
  ask: vi.fn(async () => ({ text: "An answer.", action: null, by: "assistant" as const })),
  canGo: () => true,
  onGo: vi.fn(),
  onDismiss: vi.fn(),
  onHide: vi.fn(),
};

describe("the helper with a page open in an editor (ADR 0075)", () => {
  it("offers to write into the page, and Ask still asks (STU-0388, STU-0389)", async () => {
    const write = vi.fn(async () => ({ ok: true, text: "Claude wrote into this page." }));
    render(Companion, { ...base, page: { title: "Flexbox", needs: null, write } });
    await fireEvent.click(screen.getByRole("button", { name: "Ask the helper a question" }));
    expect(screen.getByRole("heading", { name: "What should I write in Flexbox?" })).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Fill in each heading" }));
    expect(write).toHaveBeenCalledWith("Fill in each heading");
    expect(await screen.findByText("Claude wrote into this page.")).toBeTruthy();
    await fireEvent.input(screen.getByLabelText("What to write, or a question"), { target: { value: "Is this clear?" } });
    await fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(base.ask).toHaveBeenCalledWith("Is this clear?");
  });

  it("offers no writing, and says where to choose an assistant, while none is chosen (STU-0392)", async () => {
    render(Companion, { ...base, assistantName: null, page: { title: "Flexbox", needs: WRITE_NEEDS_ASSISTANT, write: vi.fn() } });
    await fireEvent.click(screen.getByRole("button", { name: "Ask the helper a question" }));
    expect(screen.getByText(WRITE_NEEDS_ASSISTANT)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Write it in the page" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Fill in each heading" })).toBeNull();
  });
});
