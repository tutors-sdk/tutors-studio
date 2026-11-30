import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { MemorySecrets } from "../../src/adapters/secrets/memory/memory-secrets.ts";
import { LocalStorageSettings } from "../../src/adapters/settings/local-storage/local-storage-settings.ts";
import type { PreferencesPort } from "../../src/application/ports/preferences.ts";
import { createPreferences } from "../../src/application/use-cases/preferences.ts";
import { defaultAppearance } from "../../src/domain/appearance.ts";
import { NETLIFY_COMING_SOON, NETLIFY_READY } from "../../src/domain/publish.ts";
import { chooserStart, defaultWelcome, HOME_WORDS, homeLine } from "../../src/domain/welcome.ts";
import { createLiveTutors } from "../../src/application/use-cases/live-tutors.ts";
import type { LocalTutorsPort } from "../../src/application/ports/local-tutors.ts";
import { workspaceFeatures } from "../../src/domain/workspace.ts";
import { StudioPreferences } from "../../src/ui/studio-preferences.svelte.ts";

const feature = await loadFeature("spec/features/welcome.feature");

/** A WebView's storage, kept between "restarts" of Studio. */
class Store {
  private readonly values = new Map<string, string>();
  getItem = (key: string) => this.values.get(key) ?? null;
  setItem = (key: string, value: string) => void this.values.set(key, value);
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describeFeature(feature, ({ Rule, AfterEachScenario }) => {
  let store: Store;
  let secrets: MemorySecrets;
  let preferences: PreferencesPort;
  let window: StudioPreferences;

  const port = () => createPreferences({ settings: new LocalStorageSettings(store), secrets });
  /** Studio opening: its preferences, and the window's, read from the store as it stands. */
  const open = async () => {
    preferences = port();
    window = new StudioPreferences(preferences, defaultAppearance);
    await settle();
    return window;
  };
  const neverOpened = () => {
    store = new Store();
    secrets = new MemorySecrets();
  };
  const choseClaude = async () => {
    neverOpened();
    await new LocalStorageSettings(store).set("welcomed", true);
    await port().setAssistant("anthropic", "");
    await open();
  };
  /** As the Settings screen does: keep the choice, then the window reads it again. */
  const turnAi = async (on: boolean) => {
    await preferences.setAiAssistance(on);
    await window.readAssistant();
  };

  AfterEachScenario(() => neverOpened());

  /** The Tutors inside Studio, wired as the app wires it (src/main.ts): the window if the lecturer turned it on, else the browser. */
  let shown: string[] = [];
  const liveTutors = () => {
    const inside: LocalTutorsPort = {
      facts: async () => ({ packageName: null, reader: false, installed: false }),
      start: async () => ({ ok: true, link: "http://127.0.0.1:4173/course/127.0.0.1:8190", startedReader: true }),
      home: async () => ({ ok: true, link: "http://127.0.0.1:4173/" }),
      show: async (link) => void shown.push(`window ${link}`),
      refresh: async () => undefined,
      note: async () => undefined,
      stop: async () => undefined,
    };
    const settings = new LocalStorageSettings(store);
    return createLiveTutors({
      build: {
        build: async () => ({ ok: true, folder: "json", generator: "tutors" }),
        buildWebsite: async () => ({ ok: false, reason: "", detail: "" }),
        validate: async () => null,
        validates: false,
      },
      tutors: inside,
      inside,
      folder: { get: async () => null, set: async () => undefined },
      where: { inWindow: () => settings.get("tutorsWindow"), browser: async (link) => void shown.push(`browser ${link}`) },
    });
  };
  const chooseHome = async (answer: string | null) => {
    await open();
    await window.chooseHome(async () => answer);
  };
  const homeIs = async (folder: string) => {
    neverOpened();
    await new LocalStorageSettings(store).set("homeFolder", folder);
    await open();
  };
  let last: string | undefined;
  /** With AI assistance off the helper isn't on screen at all, not even put away in the corner. */
  const helperGone = () => {
    expect(window.helperHidden).toBe(true);
    expect(window.helperShown).toBe(false);
  };

  Rule("When Studio opens with the welcome not yet done and no courses in its list, the Studio shall show the welcome instead of the start screen.", ({ RuleScenario }) => {
    RuleScenario("A first install", ({ Given, When, Then }) => {
      Given("a Studio that has never been opened", neverOpened);
      When("Studio opens", async () => void (await open()));
      Then("the welcome shall show", () => expect(window.welcoming).toBe(true));
    });
  });

  Rule(
    "When the lecturer finishes the welcome, the Studio shall keep each answer as its setting, turning on Advanced mode for a power user, and show the start screen.",
    ({ RuleScenario }) => {
      RuleScenario("A power user who wants Claude", ({ Given, When, Then, And }) => {
        Given("a Studio that has never been opened", neverOpened);
        When("the lecturer finishes the welcome as a power user with AI assistance and Claude", async () => {
          await open();
          await preferences.finishWelcome({ ...defaultWelcome, powerUser: true, ai: true, assistant: "anthropic" });
          await window.welcomed();
        });
        Then("Advanced mode shall be on", () => expect(window.advanced).toBe(true));
        And("AI assistance shall be on with {string} chosen", async (_, provider: string) => {
          expect(window.ai).toBe(true);
          expect((await preferences.assistant()).provider).toBe(provider);
        });
        And("the welcome shall not show", () => expect(window.welcoming).toBe(false));
        And("Studio opened again shall not show the welcome", async () => expect((await open()).welcoming).toBe(false));
      });
      RuleScenario("Keeping it simple, without AI", ({ Given, When, Then, And }) => {
        Given("a Studio that has never been opened", neverOpened);
        When("the lecturer finishes the welcome keeping it simple without AI assistance", async () => {
          await open();
          await preferences.finishWelcome({ ...defaultWelcome, ai: false });
          await window.welcomed();
        });
        Then("Advanced mode shall be off", () => expect(window.advanced).toBe(false));
        And("the helper shall be hidden", helperGone);
        And("the welcome shall not show", () => expect(window.welcoming).toBe(false));
      });
    },
  );

  Rule("While AI assistance is off, the Studio shall hide the helper and every assistant, and offer nothing that asks an AI agent.", ({ RuleScenario }) => {
    RuleScenario("Claude chosen, then AI assistance turned off", ({ Given, When, Then, And }) => {
      Given("a lecturer who chose Claude and shows the helper", async () => {
        await choseClaude();
        expect(window.chosen?.provider).toBe("anthropic");
        expect(window.helperHidden).toBe(false);
      });
      When("the lecturer turns AI assistance off", () => turnAi(false));
      Then("the helper shall be hidden", helperGone);
      // Every "Ask your AI agent" button, the helper's writing and Claude's read permission are offered only with an assistant in use.
      And("no assistant shall be in use", () => {
        expect(window.chosen).toBeNull();
        expect(window.assistantName).toBe("none");
      });
      And("the assistants on Check and publish shall be off", () => expect(workspaceFeatures(true, window.ai).assistants).toBe(false));
    });
  });

  Rule(
    "When the lecturer turns AI assistance on or off in Settings, the Studio shall show or hide the helper and the assistants at once and keep the choice the next time it opens.",
    ({ RuleScenario }) => {
      RuleScenario("Off, and still off after a restart", ({ Given, When, Then, And }) => {
        Given("a lecturer who chose Claude and shows the helper", choseClaude);
        When("the lecturer turns AI assistance off in Settings", () => turnAi(false));
        Then("the helper shall be hidden", helperGone);
        And("Studio opened again shall still have AI assistance off", async () => {
          const again = await open();
          expect(again.ai).toBe(false);
          expect(again.helperHidden).toBe(true);
        });
      });
    },
  );

  Rule("When the lecturer skips the welcome, the Studio shall keep the basics with AI assistance on and not show the welcome again.", ({ RuleScenario }) => {
    RuleScenario("Skipping", ({ Given, When, Then, And }) => {
      Given("a Studio that has never been opened", neverOpened);
      When("the lecturer skips the welcome", async () => {
        await open();
        await preferences.finishWelcome({ ...defaultWelcome });
        await window.welcomed();
      });
      Then("Advanced mode shall be off", () => expect(window.advanced).toBe(false));
      And("AI assistance shall be on with {string} chosen", async (_, provider: string) => {
        expect(window.ai).toBe(true);
        expect(window.helperHidden).toBe(false);
        expect((await preferences.assistant()).provider).toBe(provider);
      });
      And("Studio opened again shall not show the welcome", async () => expect((await open()).welcoming).toBe(false));
    });
  });

  Rule("While a lecturer already has courses in Studio's list, the Studio shall open on the start screen without the welcome.", ({ RuleScenario }) => {
    RuleScenario("A lecturer from before the welcome", ({ Given, When, Then }) => {
      Given("a Studio whose list holds {int} courses and has never shown the welcome", async (_, count: number) => {
        neverOpened();
        await new LocalStorageSettings(store).set(
          "recentCourses",
          Array.from({ length: count }, (__, i) => `/courses/course-${i}`),
        );
      });
      When("Studio opens", async () => void (await open()));
      Then("the welcome shall not show", () => expect(window.welcoming).toBe(false));
    });
  });

  Rule("When the lecturer turns AI assistance back on, the Studio shall bring back the assistant chosen before it was turned off.", ({ RuleScenario }) => {
    RuleScenario("Claude comes back", ({ Given, When, Then, And }) => {
      Given("a lecturer who chose Claude and shows the helper", choseClaude);
      When("the lecturer turns AI assistance off", () => turnAi(false));
      And("the lecturer turns AI assistance on", () => turnAi(true));
      Then("the assistant in use shall be {string}", (_, provider: string) => expect(window.chosen?.provider).toBe(provider));
      And("the helper shall show", () => expect(window.helperHidden).toBe(false));
    });
  });

  Rule(
    'While putting a course online through Netlify is not ready, the Studio shall say "Coming soon" wherever it would offer Netlify, and offer saving the course on this computer as the next action instead.',
    ({ RuleScenario }) => {
      RuleScenario("Netlify is coming soon", ({ Then, And }) => {
        // The Publish screen, Settings' Accounts and the welcome all read these (tests/ui/welcome.test.ts renders them).
        Then("Studio shall not offer Netlify yet", () => expect(NETLIFY_READY).toBe(false));
        And("Studio shall say {string} beside {string}", (_, badge: string, title: string) => {
          expect(NETLIFY_COMING_SOON.badge).toBe(badge);
          expect(NETLIFY_COMING_SOON.title).toBe(title);
        });
        And("Studio shall say {string}", (_, words: string) => expect(NETLIFY_COMING_SOON.about).toBe(words));
      });
    },
  );

  Rule("While Tutors in a window inside Studio is off, the Studio shall open Tutors, and a course live in it, in the web browser.", ({ RuleScenario }) => {
    RuleScenario("A new lecturer views their course in Tutors", ({ Given, When, Then, And }) => {
      Given("a Studio that has never been opened", () => ((shown = []), neverOpened()));
      When("the lecturer views their course in Tutors", async () => void (await liveTutors().start()));
      Then("the course shall open in the web browser", () => expect(shown).toEqual(["browser http://127.0.0.1:4173/course/127.0.0.1:8190"]));
      And("no Tutors window shall open", () => expect(shown.some((line) => line.startsWith("window"))).toBe(false));
    });
    RuleScenario("Tutors' home page", ({ Given, When, Then }) => {
      Given("a Studio that has never been opened", () => ((shown = []), neverOpened()));
      When("the lecturer views Tutors locally", async () => void (await liveTutors().home()));
      Then("Tutors' home page shall open in the web browser", () => expect(shown).toEqual(["browser http://127.0.0.1:4173/"]));
    });
  });

  Rule(
    "When the lecturer turns on Tutors in a window inside Studio, the Studio shall open Tutors in a window of its own from then on and keep the choice the next time it opens.",
    ({ RuleScenario }) => {
      RuleScenario("The Tutors window turned on in Settings", ({ Given, When, Then, And }) => {
        Given("a Studio that has never been opened", () => ((shown = []), neverOpened()));
        When("the lecturer turns on Tutors in a window inside Studio", async () => {
          await open();
          await preferences.setTutorsWindow(true);
        });
        And("the lecturer views their course in Tutors", async () => void (await liveTutors().start()));
        Then("the course shall open in the Tutors window", () => expect(shown).toEqual(["window http://127.0.0.1:4173/course/127.0.0.1:8190"]));
        And("nothing shall open in the web browser", () => expect(shown.some((line) => line.startsWith("browser"))).toBe(false));
        And("Studio opened again shall still open Tutors in its window", async () => {
          await open();
          expect(await preferences.tutorsWindow()).toBe(true);
        });
      });
      RuleScenario("Chosen in the welcome", ({ Given, When, Then, And }) => {
        Given("a Studio that has never been opened", () => ((shown = []), neverOpened()));
        When("the lecturer finishes the welcome with Tutors in a window inside Studio", async () => {
          await open();
          await preferences.finishWelcome({ ...defaultWelcome, tutorsWindow: true });
        });
        And("the lecturer views their course in Tutors", async () => void (await liveTutors().start()));
        Then("the course shall open in the Tutors window", () => expect(shown).toEqual(["window http://127.0.0.1:4173/course/127.0.0.1:8190"]));
      });
    },
  );

  Rule("The Studio shall show its home folder on the start screen, or say that none is set.", ({ RuleScenario }) => {
    RuleScenario("No home folder yet", ({ Given, Then, And }) => {
      Given("a Studio that has never been opened", async () => (neverOpened(), void (await open())));
      Then("the start screen shall say {string}", (_, words: string) => expect(homeLine(window.home)).toBe(words));
      And("it shall offer {string}", (_, button: string) => expect(window.home === null ? HOME_WORDS.set : HOME_WORDS.change).toBe(button));
    });
    RuleScenario("A home folder", ({ Given, Then, And }) => {
      Given("a Studio whose home folder is {string}", (_, folder: string) => homeIs(folder));
      Then("the start screen shall say {string}", (_, words: string) => expect(homeLine(window.home)).toBe(words));
      And("it shall offer {string}", (_, button: string) => expect(window.home === null ? HOME_WORDS.set : HOME_WORDS.change).toBe(button));
    });
  });

  Rule("When the lecturer chooses Set home or Change home and picks a folder, the Studio shall make it the home folder and keep it the next time it opens.", ({ RuleScenario }) => {
    RuleScenario("Setting home", ({ Given, When, Then, And }) => {
      Given("a Studio that has never been opened", neverOpened);
      When("the lecturer chooses Set home and picks {string}", (_, folder: string) => chooseHome(folder));
      Then("the start screen shall say {string}", (_, words: string) => expect(homeLine(window.home)).toBe(words));
      And("Studio opened again shall have {string} as its home folder", async (_, folder: string) => expect((await open()).home).toBe(folder));
    });
    RuleScenario("Changing home, then cancelling", ({ Given, When, Then }) => {
      Given("a Studio whose home folder is {string}", (_, folder: string) => homeIs(folder));
      When("the lecturer chooses Change home and cancels", () => window.chooseHome(async () => null));
      Then("the start screen shall say {string}", (_, words: string) => expect(homeLine(window.home)).toBe(words));
    });
    RuleScenario("Home chosen in the welcome", ({ Given, When, Then }) => {
      Given("a Studio that has never been opened", neverOpened);
      When("the lecturer finishes the welcome with the home folder {string}", async (_, folder: string) => {
        await open();
        await preferences.finishWelcome({ ...defaultWelcome, home: folder });
      });
      Then("Studio opened again shall have {string} as its home folder", async (_, folder: string) => expect((await open()).home).toBe(folder));
    });
  });

  Rule("While a home folder is set, the Studio shall start its folder chooser in it.", ({ RuleScenario }) => {
    RuleScenario("The chooser starts at home", ({ Given, And, Then }) => {
      Given("a Studio whose home folder is {string}", (_, folder: string) => homeIs(folder));
      And("the chooser would otherwise start beside the folder last chosen, {string}", (_, folder: string) => void (last = folder));
      Then("the folder chooser shall start in {string}", async (_, folder: string) => expect(chooserStart(await preferences.home(), last)).toBe(folder));
    });
    RuleScenario("No home yet", ({ Given, And, Then }) => {
      Given("a Studio that has never been opened", async () => (neverOpened(), void (await open())));
      And("the chooser would otherwise start beside the folder last chosen, {string}", (_, folder: string) => void (last = folder));
      Then("the folder chooser shall start in {string}", async (_, folder: string) => expect(chooserStart(await preferences.home(), last)).toBe(folder));
    });
  });
});
