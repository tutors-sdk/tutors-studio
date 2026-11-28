import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import StartScreen from "../../src/ui/components/StartScreen.svelte";

describe("the start screen", () => {
  it("lists the recent courses and opens one by its folder", async () => {
    const onRecent = vi.fn();
    render(StartScreen, {
      onOpen: vi.fn(),
      onNew: vi.fn(),
      onRecent,
      recent: [
        { path: "/courses/mobile", name: "mobile" },
        { path: "/courses/web-dev", name: "web-dev" },
      ],
    });
    expect(screen.getByRole("heading", { name: "Your courses" })).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: /web-dev/ }));
    expect(onRecent).toHaveBeenCalledWith("/courses/web-dev");
  });

  it("says why a course didn't open", () => {
    render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), notice: "Studio couldn't find mobile where it was, so it is off the list." });
    expect(screen.getByRole("status").textContent).toContain("couldn't find mobile");
  });

  it("forgets a course by its folder, and says its files stay", async () => {
    const onForget = vi.fn();
    render(StartScreen, {
      onOpen: vi.fn(),
      onNew: vi.fn(),
      onRecent: vi.fn(),
      onForget,
      recent: [
        { path: "/courses/mobile", name: "mobile" },
        { path: "/courses/web-dev", name: "web-dev" },
      ],
    });
    expect(screen.getByText(/Its folder and files stay where they are/)).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Forget web-dev" }));
    expect(onForget).toHaveBeenCalledWith("/courses/web-dev");
  });

  it("offers to put back the course just forgotten", async () => {
    const onPutBack = vi.fn();
    render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), notice: "Studio has forgotten web-dev. Its folder and files are where they were.", onPutBack });
    await fireEvent.click(screen.getByRole("button", { name: "Put it back" }));
    expect(onPutBack).toHaveBeenCalled();
  });

  it("shows no Forget button where courses can't be forgotten", () => {
    render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), onRecent: vi.fn(), recent: [{ path: "/courses/mobile", name: "mobile" }] });
    expect(screen.queryByRole("button", { name: /Forget/ })).toBeNull();
  });

  it("offers the sample course on a first run, and not once Studio lists a course (STU-0210)", async () => {
    const onSample = vi.fn();
    const first = render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), onSample });
    await fireEvent.click(screen.getByRole("button", { name: "Try it with a sample course" }));
    expect(onSample).toHaveBeenCalled();
    first.unmount();
    render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), onSample, onRecent: vi.fn(), recent: [{ path: "/courses/web-dev", name: "web-dev" }] });
    expect(screen.queryByRole("button", { name: "Try it with a sample course" })).toBeNull();
  });
});

describe("View Tutors locally (STU-0311)", () => {
  it("is a side button that opens Tutors, and says why it couldn't", async () => {
    const onView = vi.fn();
    const { rerender } = render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), tutors: { onView, opening: null, failed: null } });
    await fireEvent.click(screen.getByRole("button", { name: "View Tutors locally" }));
    expect(onView).toHaveBeenCalled();
    await rerender({ onOpen: vi.fn(), onNew: vi.fn(), tutors: { onView, opening: null, failed: "Studio couldn't open the Tutors inside it." } });
    expect(screen.getByRole("alert").textContent).toContain("couldn't open");
  });

  it("isn't there where Studio can't show Tutors", () => {
    render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn() });
    expect(screen.queryByRole("button", { name: "View Tutors locally" })).toBeNull();
  });
});

describe("Open the Studio guide (STU-0356)", () => {
  it("is offered on every start screen, first run or not, and opens the guide", async () => {
    const onGuide = vi.fn();
    const first = render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), onGuide });
    await fireEvent.click(screen.getByRole("button", { name: "Open the Studio guide" }));
    expect(onGuide).toHaveBeenCalled();
    first.unmount();
    render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn(), onGuide, onRecent: vi.fn(), recent: [{ path: "/courses/web-dev", name: "web-dev" }] });
    expect(screen.getByRole("button", { name: "Open the Studio guide" })).toBeTruthy();
  });

  it("isn't there when Studio carries no guide", () => {
    render(StartScreen, { onOpen: vi.fn(), onNew: vi.fn() });
    expect(screen.queryByRole("button", { name: "Open the Studio guide" })).toBeNull();
  });
});
