import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import Welcome from "../../src/ui/components/Welcome.svelte";
import StartScreen from "../../src/ui/components/StartScreen.svelte";
import Settings from "../../src/ui/components/Settings.svelte";
import Accounts from "../../src/ui/components/Accounts.svelte";
import { MemorySettings } from "../../src/adapters/settings/memory/memory-settings.ts";
import { MemorySecrets } from "../../src/adapters/secrets/memory/memory-secrets.ts";
import { createPreferences } from "../../src/application/use-cases/preferences.ts";
import { defaultAppearance } from "../../src/domain/appearance.ts";
import type { Accounts as AccountsUseCase } from "../../src/application/use-cases/accounts.ts";

const fresh = () => createPreferences({ settings: new MemorySettings(), secrets: new MemorySecrets() });

describe("the welcome on a first install (STU-0411, STU-0412)", () => {
  it("asks how the lecturer works, about AI, and how Studio looks, then keeps the answers", async () => {
    const preferences = fresh();
    const onDone = vi.fn();
    render(Welcome, { preferences, appearance: defaultAppearance, onAppearance: vi.fn(), onDone });
    expect(screen.getByRole("heading", { name: "Welcome to Tutors Studio" })).toBeTruthy();
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    await fireEvent.click(screen.getByRole("radio", { name: /I'm a power user/ }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Would you like AI assistance?")).toBeTruthy();
    await fireEvent.click(screen.getByRole("radio", { name: /^Claude/ }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("How should Studio look?")).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Start using Studio" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(await preferences.advanced()).toBe(true);
    expect(await preferences.aiAssistance()).toBe(true);
    expect((await preferences.assistant()).provider).toBe("anthropic");
    expect(await preferences.welcomed()).toBe(true);
  });

  it("hides the choice of assistant when the lecturer wants no AI, and keeps that", async () => {
    const preferences = fresh();
    const onDone = vi.fn();
    render(Welcome, { preferences, appearance: defaultAppearance, onAppearance: vi.fn(), onDone });
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Which assistant?")).toBeTruthy();
    await fireEvent.click(screen.getByRole("radio", { name: /No AI, thanks/ }));
    expect(screen.queryByText("Which assistant?")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("button", { name: "Start using Studio" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(await preferences.aiAssistance()).toBe(false);
    expect(await preferences.advanced()).toBe(false);
  });

  it("changes how Studio looks as the lecturer chooses", async () => {
    const onAppearance = vi.fn();
    render(Welcome, { preferences: fresh(), appearance: defaultAppearance, onAppearance, onDone: vi.fn() });
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(onAppearance).toHaveBeenCalledWith({ ...defaultAppearance, theme: "dark" });
  });

  it("skips with the basics and AI assistance on (STU-0415)", async () => {
    const preferences = fresh();
    const onDone = vi.fn();
    render(Welcome, { preferences, appearance: defaultAppearance, onAppearance: vi.fn(), onDone });
    await fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(await preferences.welcomed()).toBe(true);
    expect(await preferences.aiAssistance()).toBe(true);
    expect(await preferences.advanced()).toBe(false);
  });
});

describe("Settings, AI assistance (STU-0414)", () => {
  const props = (preferences = fresh(), onAssistant = vi.fn()) => ({
    preferences,
    appearance: defaultAppearance,
    onAppearance: vi.fn(),
    onClose: vi.fn(),
    onAssistant,
    advanced: false,
    onAdvanced: vi.fn(),
    companionHidden: false,
    onCompanionHidden: vi.fn(),
  });

  it("turns AI assistance off, hides the helper and assistant settings, and tells the window", async () => {
    const preferences = fresh();
    const onAssistant = vi.fn();
    render(Settings, props(preferences, onAssistant));
    expect(screen.getByRole("checkbox", { name: "Show the helper" })).toBeTruthy();
    // Settings has read what is kept once the assistant choices show.
    await screen.findByRole("radiogroup", { name: "Assistant" });
    await fireEvent.click(screen.getByRole("checkbox", { name: "Use AI assistance" }));
    await waitFor(() => expect(onAssistant).toHaveBeenCalled());
    expect(await preferences.aiAssistance()).toBe(false);
    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "Show the helper" })).toBeNull());
    expect(screen.queryByRole("radiogroup", { name: "Assistant" })).toBeNull();
  });
});

describe("Settings, Accounts while Netlify is coming soon (STU-0418)", () => {
  it("says Netlify is coming soon and offers no sign-in", () => {
    const accounts = { host: vi.fn() } as unknown as AccountsUseCase;
    render(Accounts, { accounts, advanced: false });
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sign in/ })).toBeNull();
    expect(accounts.host).not.toHaveBeenCalled();
  });
});

describe("the start screen's home folder (STU-0421, STU-0422)", () => {
  const base = { onOpen: vi.fn(), onNew: vi.fn() };

  it("says no home is set and offers Set home", async () => {
    const onChoose = vi.fn();
    render(StartScreen, { ...base, home: { folder: null, onChoose } });
    expect(screen.getByText(/No home folder yet/)).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Set home" }));
    expect(onChoose).toHaveBeenCalledOnce();
  });

  it("shows the home folder and offers Change home", () => {
    render(StartScreen, { ...base, home: { folder: "/Users/lecturer/Courses", onChoose: vi.fn() } });
    expect(screen.getByText("Home: /Users/lecturer/Courses")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change home" })).toBeTruthy();
  });
});

describe("the welcome's home folder and Tutors window, on the desktop (STU-0412)", () => {
  it("keeps the home chosen and the Tutors window choice", async () => {
    const preferences = fresh();
    const onDone = vi.fn();
    const choose = vi.fn(async () => "/Users/lecturer/Teaching");
    render(Welcome, { preferences, appearance: defaultAppearance, onAppearance: vi.fn(), choose, onDone });
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect((screen.getByRole("checkbox", { name: "Show Tutors in a window inside Studio" }) as HTMLInputElement).checked).toBe(false);
    await fireEvent.click(screen.getByRole("button", { name: "Set home" }));
    expect(await screen.findByText("Home: /Users/lecturer/Teaching")).toBeTruthy();
    await fireEvent.click(screen.getByRole("checkbox", { name: "Show Tutors in a window inside Studio" }));
    await fireEvent.click(screen.getByRole("button", { name: "Start using Studio" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(await preferences.home()).toBe("/Users/lecturer/Teaching");
    expect(await preferences.tutorsWindow()).toBe(true);
  });
});

describe("Settings, Tutors and folders (STU-0420, STU-0422)", () => {
  it("turns on the Tutors window and changes home", async () => {
    const preferences = fresh();
    const choose = vi.fn(async () => "/Users/lecturer/Courses");
    const tutors = { port: { folder: async () => null, ownAllowed: async () => false, inside: true } as never, choose };
    render(Settings, {
      preferences,
      appearance: defaultAppearance,
      onAppearance: vi.fn(),
      onClose: vi.fn(),
      advanced: false,
      onAdvanced: vi.fn(),
      companionHidden: false,
      onCompanionHidden: vi.fn(),
      tutors,
    });
    const box = (await screen.findByRole("checkbox", { name: "Show Tutors in a window inside Studio" })) as HTMLInputElement;
    expect(box.checked).toBe(false);
    await fireEvent.click(box);
    await waitFor(async () => expect(await preferences.tutorsWindow()).toBe(true));
    await fireEvent.click(screen.getByRole("button", { name: "Set home" }));
    expect(await screen.findByText("Home: /Users/lecturer/Courses")).toBeTruthy();
    expect(await preferences.home()).toBe("/Users/lecturer/Courses");
  });
});
