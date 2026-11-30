import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { nodeInsideTutors } from "../../src/adapters/local-tutors/node/node-inside-tutors.ts";
import { nodeLibraryTutors } from "../../src/adapters/local-tutors/node/node-library-tutors.ts";
import { nodeTutorsGuide } from "../../src/adapters/local-tutors/node/node-tutors-guide.ts";
import { closeServer } from "../../src/adapters/local-tutors/node/serve-folder.ts";
import type { LiveTutorsPort } from "../../src/application/ports/live-tutors.ts";
import { createLiveTutors } from "../../src/application/use-cases/live-tutors.ts";
import { GUIDE_NAME, guideVisit, STUDIO_HOME } from "../../src/domain/guide.ts";
import type { ReaderVisit } from "../../src/domain/library-tutors.ts";
import { removeFolder } from "../../tests/support/fake-tutors.ts";
import { stepsInPlace } from "../../scripts/bundle.ts";

/** Whether the desktop app's opener scope lets the window open a link in the browser; Tauri refuses any other. */
const openerAllows = (link: string) => {
  const capability = JSON.parse(readFileSync("src-tauri/capabilities/default.json", "utf8")) as { permissions: (string | { identifier: string; allow?: { url: string }[] })[] };
  const scope = capability.permissions.flatMap((p) => (typeof p === "object" && p.identifier === "opener:allow-open-url" ? (p.allow ?? []) : []));
  return scope.some(({ url }) => new RegExp(`^${url.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`).test(link));
};

const feature = await loadFeature("spec/features/guide-in-tutors.feature");

describeFeature(feature, ({ Rule, AfterEachScenario }) => {
  let folders: string[] = [];
  let reader: string | null = null;
  let built: string | null = null;
  let course = "";
  const home = { visits: [] as ReaderVisit[] };
  let guide: ReturnType<typeof nodeTutorsGuide> | null = null;
  let live: LiveTutorsPort | null = null;
  let opened: { ok: true; link: string } | { ok: false; reason: string } | null = null;
  /** Where Tutors opens: null for the Tutors window, else the links opened in the browser. */
  let browser: string[] | null = null;
  const theBrowserMayOpenIt = () => expect(openerAllows(browser![0]), browser![0]).toBe(true);

  AfterEachScenario(async () => {
    await live?.stop();
    await closeServer(guide?.server ?? null);
    for (const folder of folders.splice(0)) removeFolder(folder);
    reader = built = null;
    home.visits = [];
    guide = live = opened = null;
    browser = null;
  });

  const made = (prefix: string) => {
    const folder = mkdtempSync(join(tmpdir(), prefix));
    folders.push(folder);
    return folder;
  };
  const theInsideReader = () => {
    reader = made("reader-");
    writeFileSync(join(reader, "200.html"), "<html>Tutors reader</html>");
  };
  /** The guide's build as `pnpm bundle guide` leaves it: tutors.json and the rest. */
  const theGuideBuilt = () => {
    built = made("guide-build-");
    writeFileSync(join(built, "tutors.json"), JSON.stringify({ title: GUIDE_NAME }));
  };
  const theTutors = () => {
    course = made("course-");
    mkdirSync(join(course, "json"));
    writeFileSync(join(course, "json", "tutors.json"), "{}");
    writeFileSync(join(course, "course.md"), "# A course\n");
    guide = nodeTutorsGuide(built, home);
    live = createLiveTutors({
      build: {
        build: async () => ({ ok: true, folder: join(course, "json"), generator: "fake" }),
        buildWebsite: async () => ({ ok: false, reason: "", detail: "" }),
        validate: async () => null,
      } as never,
      tutors: nodeInsideTutors(course, reader),
      inside: { ...nodeInsideTutors(course, reader), show: async () => {} },
      folder: { get: async () => null, set: async () => {} },
      guide,
      where: browser === null ? undefined : { inWindow: async () => false, browser: async (link) => void browser!.push(link) },
    });
    return live;
  };
  const opensHome = async () => void (opened = await theTutors().home());
  const listed = (title: string) => home.visits.filter((visit) => visit.title === title);
  const guideAnswers = async () => {
    const [entry] = listed(GUIDE_NAME);
    const answer = await fetch(`http://${entry?.id ?? `127.0.0.1:${(await guide!.serve()) ?? 0}`}/tutors.json`);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("access-control-allow-origin")).toBe("*");
    expect(await answer.json()).toEqual({ title: GUIDE_NAME });
  };

  Rule(
    "When the lecturer opens Tutors' home page in the Tutors window, the Studio shall list the Studio guide there, served on this computer only, beside the courses already listed.",
    ({ RuleScenario }) => {
      RuleScenario("Tutors' home page", ({ Given, When, Then, And }) => {
        Given("the Tutors reader inside Studio", theInsideReader);
        And("the Studio guide built for Tutors", theGuideBuilt);
        And("Tutors' home page already lists a course called {string}", (_, title: string) => void home.visits.push({ id: "reference-course", title }));
        When("the lecturer opens Tutors' home page", opensHome);
        Then("Tutors' home page shall list {string}, served on 127.0.0.1", (_, title: string) => {
          expect(opened?.ok).toBe(true);
          expect(listed(title)).toHaveLength(1);
          expect(listed(title)[0].id).toMatch(/^127\.0\.0\.1:82\d\d$/);
        });
        And("the guide's build shall answer there, with the header a reader elsewhere needs", guideAnswers);
        And("Tutors' home page shall still list {string}", (_, title: string) => expect(listed(title)).toHaveLength(1));
      });
    },
  );

  Rule("The Studio shall carry the Studio guide already built for Tutors, so the guide opens in Tutors with nothing to build.", ({ RuleScenario }) => {
    RuleScenario("Built into the installer", ({ Then, And }) => {
      Then("every build of the app with the reader shall carry the guide's build as a resource", () => {
        const resources = JSON.parse(readFileSync("src-tauri/tauri.reader.conf.json", "utf8")).bundle.resources as Record<string, string>;
        expect(resources["resources/guide/"]).toBe("guide/");
        expect(readFileSync("scripts/bundle.ts", "utf8")).toContain('export const GUIDE_BUILD = "src-tauri/resources/guide";');
      });
      And("the release and the desktop journeys shall build the guide before the app", () => {
        for (const workflow of [".github/workflows/release.yml", ".github/workflows/ci.yml"]) {
          const text = readFileSync(workflow, "utf8");
          expect(text.indexOf("pnpm bundle guide")).toBeGreaterThan(0);
          expect(text.indexOf("run: pnpm bundle guide")).toBeLessThan(text.lastIndexOf("run: pnpm tauri build"));
        }
      });
    });
  });

  Rule("If this copy of Studio carries no built guide, then the Studio shall open Tutors' home page as before and list no guide.", ({ RuleScenario }) => {
    RuleScenario("No guide in this copy", ({ Given, When, Then, And }) => {
      Given("the Tutors reader inside Studio", theInsideReader);
      And("a copy of Studio without the guide built", () => void (built = null));
      When("the lecturer opens Tutors' home page", opensHome);
      Then("Tutors' home page shall open", () => expect(opened?.ok).toBe(true));
      And("Tutors' home page shall list no guide", () => expect(listed(GUIDE_NAME)).toHaveLength(0));
    });
  });

  Rule("When the Studio lists the library in Tutors, the Studio shall leave the Studio guide listed on Tutors' home page.", ({ RuleScenario }) => {
    RuleScenario("The library joins the guide", ({ Given, When, Then, And }) => {
      Given("the Tutors reader inside Studio", theInsideReader);
      And("the Studio guide built for Tutors", theGuideBuilt);
      When("the lecturer opens Tutors' home page", opensHome);
      And("the Studio lists a library course called {string} in Tutors", async (_, title: string) => {
        const library = nodeLibraryTutors(made("cache-"), async () => ({ ok: false, reason: "", detail: "" }));
        library.home = home.visits;
        await library.list("http://127.0.0.1:8200/", [{ id: "127.0.0.1:8300", title, credits: "In your library: Teaching/web-dev" }]);
        home.visits = library.home;
      });
      Then("Tutors' home page shall list {string}", (_, title: string) => expect(listed(title)).toHaveLength(1));
      And("Tutors' home page shall list {string}", (_, title: string) => expect(listed(title)).toHaveLength(1));
    });
  });

  Rule(
    "When the lecturer views a course in the Tutors window, the Studio shall serve the Studio guide too, so the guide listed on Tutors' home page still opens.",
    ({ RuleScenario }) => {
      RuleScenario("From a course", ({ Given, When, Then, And }) => {
        Given("the Tutors reader inside Studio", theInsideReader);
        And("the Studio guide built for Tutors", theGuideBuilt);
        When("the lecturer views a course in the Tutors window", async () => expect((await theTutors().start()).ok).toBe(true));
        Then("the guide's build shall answer there, with the header a reader elsewhere needs", guideAnswers);
      });
    },
  );

  Rule(
    "If the Studio serves the Studio guide on another port than before, then the Studio shall list the guide once on Tutors' home page, in place of its old entry.",
    ({ RuleScenario }) => {
      RuleScenario("Another port", ({ Given, When, Then, And }) => {
        Given("the Studio guide built for Tutors", () => {
          theGuideBuilt();
          guide = nodeTutorsGuide(built, home);
        });
        And("Tutors' home page lists the guide served on port {int}", async (_, port: number) => guide!.list("http://127.0.0.1:8200/", guideVisit(port)));
        When("the Studio lists the guide served on port {int}", async (_, port: number) => guide!.list("http://127.0.0.1:8200/", guideVisit(port)));
        Then("Tutors' home page shall list {string} once, served on port {int}", (_, title: string, port: number) => {
          expect(listed(title).map((visit) => visit.id)).toEqual([`127.0.0.1:${port}`]);
        });
      });
    },
  );

  Rule(
    "When the lecturer opens Tutors' home page in their web browser, the Studio shall open it through a page of its own on the reader inside Studio that lists the Studio guide there and goes on to the home page.",
    ({ RuleScenario }) => {
      RuleScenario("Tutors in the browser", ({ Given, When, Then, And }) => {
        Given("the Tutors reader inside Studio", theInsideReader);
        And("the Studio guide built for Tutors", theGuideBuilt);
        And("Tutors opens in the browser", () => void (browser = []));
        When("the lecturer opens Tutors' home page", opensHome);
        Then("the browser shall open Studio's own page on the reader inside Studio", () => {
          expect(opened?.ok).toBe(true);
          expect(browser).toEqual([`${(opened as { link: string }).link.replace(/\/$/, "")}${STUDIO_HOME}`]);
          expect(browser![0]).toMatch(/^http:\/\/127\.0\.0\.1:82\d\d\/studio-home$/);
        });
        And("Studio's window shall be allowed to open that page in the browser", theBrowserMayOpenIt);
        And("Tutors' home page shall list {string}, served on 127.0.0.1", (_, title: string) => {
          expect(listed(title)).toHaveLength(1);
          expect(listed(title)[0].id).toMatch(/^127\.0\.0\.1:829\d$/);
        });
      });
    },
  );

  Rule(
    "When the lecturer opens the Studio guide from the start screen, the Studio shall show the guide it carries in Tutors on this computer, asking for no folder and building nothing.",
    ({ RuleScenario }) => {
      RuleScenario("Open the Studio guide", ({ Given, When, Then, And }) => {
        Given("the Tutors reader inside Studio", theInsideReader);
        And("the Studio guide built for Tutors", theGuideBuilt);
        And("Tutors opens in the browser", () => void (browser = []));
        When("the lecturer opens the Studio guide", async () => void (opened = await theTutors().guide()));
        Then("the browser shall open the guide in the reader inside Studio", () => {
          expect(opened?.ok).toBe(true);
          expect(browser).toHaveLength(1);
          expect(browser![0]).toMatch(/^http:\/\/127\.0\.0\.1:82\d\d\/course\/127\.0\.0\.1:829\d$/);
        });
        And("Studio's window shall be allowed to open that page in the browser", theBrowserMayOpenIt);
        And("the guide's build shall answer there, with the header a reader elsewhere needs", guideAnswers);
      });
    },
  );

  Rule("If this copy of Studio carries no guide built for Tutors, then the Studio shall say so when the lecturer opens the Studio guide, and open nothing.", ({ RuleScenario }) => {
    RuleScenario("No guide in this copy", ({ Given, When, Then, And }) => {
      Given("the Tutors reader inside Studio", theInsideReader);
      And("a copy of Studio without the guide built", () => void (built = null));
      And("Tutors opens in the browser", () => void (browser = []));
      When("the lecturer opens the Studio guide", async () => void (opened = await theTutors().guide()));
      Then("Studio shall say {string}", (_, words: string) => expect(opened).toEqual({ ok: false, reason: words, detail: "" }));
      And("the browser shall open nothing", () => expect(browser).toEqual([]));
    });
  });

  Rule("The Studio shall carry the Studio guide built with every lab step's address inside its lab, so each lab opens in Tutors.", ({ RuleScenario }) => {
    const lab = (id: string) =>
      JSON.stringify({ type: "course", los: [{ type: "topic", los: [{ type: "lab", route: "/lab/c/t/l", los: [{ type: "step", id, route: `/lab/c/t/l/${id}` }] }] }] });
    RuleScenario("Lab steps where Tutors looks for them", ({ Then, And }) => {
      Then("a lab whose steps carry the folder the course was built in shall be refused", () => expect(stepsInPlace(lab("cache/guide-build/t/l/00.Setup"))).toBe(false));
      And("a lab whose steps sit inside it shall pass", () => expect(stepsInPlace(lab("Setup"))).toBe(true));
      And("the guide shall be built outside any folder with a dot in its name", () => {
        const bundle = readFileSync("scripts/bundle.ts", "utf8");
        expect(bundle).toContain('const guideCopy = () => join(tmpdir(), "tutors-studio-guide-build");');
        expect(bundle).toContain("if (!stepsInPlace(");
      });
    });
  });
});
