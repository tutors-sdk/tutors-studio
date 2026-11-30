import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import Publish from "../../src/ui/components/Publish.svelte";
import type { PublishingPort } from "../../src/application/ports/publishing.ts";

function publishing(overrides: Partial<PublishingPort> = {}): PublishingPort {
  return {
    save: vi.fn(async (progress?: (step: string) => void) => {
      progress?.("Checking the course");
      return { ok: true as const, added: ["netlify.toml"], warnings: 1 };
    }),
    host: vi.fn(async () => ({ name: "Netlify", signedIn: true })),
    site: vi.fn(async () => null),
    changes: vi.fn(async () => null),
    saveWebsite: vi.fn(),
    publish: vi.fn(async () => ({ ok: true as const, siteUrl: "https://web-development.netlify.app", readerUrl: "https://tutors.dev/course/web-development", uploaded: 3 })),
    ...overrides,
  } as PublishingPort;
}
// Netlify is coming soon (STU-0418): these tests keep its screen working, behind the switch, for when it is ready.
const props = { courseName: "Web Development", advanced: false, openLink: vi.fn(), onClose: vi.fn(), netlify: true };

describe("the publish screen", () => {
  it("says publishing needs the desktop app in the browser preview", () => {
    render(Publish, { ...props, publishing: null, errors: 0 });
    expect(screen.queryByRole("button", { name: "Save the course" })).toBeNull();
  });

  it("won't save a course with problems to fix", () => {
    render(Publish, { ...props, publishing: publishing(), errors: 2 });
    expect((screen.getByRole("button", { name: "Save the course" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("saves, says what it added, and tells the course map", async () => {
    const port = publishing();
    const onSaved = vi.fn();
    render(Publish, { ...props, publishing: port, errors: 0, onSaved });
    await fireEvent.click(screen.getByRole("button", { name: "Save the course" }));
    const result = await screen.findByRole("status");
    expect(result.textContent).toContain("Studio added the setup Tutors expects: netlify.toml.");
    expect(result.textContent).toContain("1 suggestion under Check");
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it("sends the lecturer to Settings to sign in before it can publish", async () => {
    const port = publishing({ host: vi.fn(async () => ({ name: "Netlify", signedIn: false })) });
    const onSettings = vi.fn();
    render(Publish, { ...props, publishing: port, errors: 0, onSettings });
    await fireEvent.click(await screen.findByRole("button", { name: "Sign in under Settings" }));
    expect(onSettings).toHaveBeenCalledOnce();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("publishes changes to the site it remembers in one press", async () => {
    const port = publishing({ site: vi.fn(async () => "web-development") });
    render(Publish, { ...props, publishing: port, errors: 0 });
    await fireEvent.click(await screen.findByRole("button", { name: "Publish changes" }));
    expect(port.publish).toHaveBeenCalledWith("web-development", expect.any(Function));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("offers Save as a website only in Advanced mode", async () => {
    const folders = { choose: vi.fn(), show: vi.fn() };
    const { unmount } = render(Publish, { ...props, publishing: publishing(), errors: 0, folders });
    expect(screen.queryByRole("button", { name: "Save as a website…" })).toBeNull();
    unmount();
    render(Publish, { ...props, advanced: true, publishing: publishing(), errors: 0, folders });
    expect(screen.getByRole("button", { name: "Save as a website…" })).toBeTruthy();
  });

  it("publishes under a site name it checks, and links to where students read it", async () => {
    const port = publishing();
    const openLink = vi.fn();
    render(Publish, { ...props, publishing: port, errors: 0, openLink });
    const site = await screen.findByRole("textbox");
    await fireEvent.input(site, { target: { value: "Web Dev" } });
    expect(screen.getByText(/Use lower-case letters/)).toBeTruthy();
    await fireEvent.input(site, { target: { value: "web-development" } });
    const button = screen.getAllByRole("button").find((candidate) => candidate.textContent?.includes("ublish"))!;
    await fireEvent.click(button);
    expect(port.publish).toHaveBeenCalledWith("web-development", expect.any(Function));
    await fireEvent.click(await screen.findByRole("button", { name: "https://tutors.dev/course/web-development" }));
    expect(openLink).toHaveBeenCalledWith("https://tutors.dev/course/web-development");
  });

  it("says when the course last went online and what changed since", async () => {
    const port = publishing({
      site: vi.fn(async () => "web-development"),
      changes: vi.fn(async () => ({ at: "2026-11-10T09:00:00Z", lines: ['Added: Lab "Set up".'] })),
    });
    render(Publish, { ...props, publishing: port, errors: 0 });
    expect(await screen.findByText("Last published on 10 November 2026. Since then:")).toBeTruthy();
    expect(screen.getByText('Added: Lab "Set up".')).toBeTruthy();
  });
});

describe("the publish screen while Netlify is coming soon (STU-0418)", () => {
  it("says Netlify is coming soon, asks nothing of it, and makes saving the next action", async () => {
    const port = publishing();
    render(Publish, { ...props, netlify: undefined, publishing: port, errors: 0 });
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(screen.getByText(/Put your course online with Netlify/)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Publish|Sign in/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Save the course" }).className).toContain("primary");
    expect(port.host).not.toHaveBeenCalled();
  });
});
