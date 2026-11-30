import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { validate } from "@tutors/course-rules";
import { runHeadlessGuide } from "../../src/adapters/cli/headless/headless.ts";
import { NodeFileSystem, nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { GUIDE_SOURCE, nodeGuide } from "../../src/adapters/guide/node/node-guide.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { createGuideCourse, openGuide } from "../../src/application/use-cases/guide-course.ts";
import { GUIDE_FOLDER, GUIDE_NOTICE, VIDEO_TO_COME } from "../../src/domain/guide.ts";
import type { CourseNode } from "@tutors/course-rules";

const feature = await loadFeature("spec/features/guide.feature");

/** Every node of the guide as Tutors' rules read it, depth first. */
const nodes = async (): Promise<CourseNode[]> => {
  const all: CourseNode[] = [];
  const walk = (node: CourseNode) => (all.push(node), node.children.forEach(walk));
  (await courseRules.buildTree(new NodeFileSystem(GUIDE_SOURCE))).children.forEach(walk);
  return all;
};

/** A learning object's title, as Tutors reads it: the first heading of its first markdown file. */
const titleOf = (node: CourseNode): string => {
  const page = node.files.filter((file) => file.name.endsWith(".md")).sort((a, b) => a.name.localeCompare(b.name))[0];
  const heading = page ? readFileSync(join(GUIDE_SOURCE, page.path), "utf8").match(/^#\s+(.+)$/m) : null;
  return heading?.[1]?.trim() ?? "";
};

/** The pages of the guide: every markdown file, by its path. */
const pages = async (): Promise<Map<string, string>> =>
  new Map((await nodeGuide().files()).filter((file) => file.path.endsWith(".md")).map((file) => [file.path, new TextDecoder().decode(file.content)] as const));

describeFeature(feature, ({ Rule, AfterEachScenario }) => {
  let parent = "";
  let lines: string[] = [];
  let code = 0;
  /** What Studio keeps between openings, how many folders it asked for, and what it opened. */
  let remembered: string | null = null;
  let asked = 0;
  let opened: string | null = null;
  let tree: CourseNode[] = [];

  AfterEachScenario(() => {
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = "";
    lines = [];
    remembered = null;
    asked = 0;
    opened = null;
  });

  /** Opens the guide the way the app does, with a folder chooser that answers with `parent`. */
  const openTheGuide = async () => {
    const result = await openGuide<string>({
      remembered: async () => remembered,
      remember: async (folder) => void (remembered = folder),
      open: async (folder) => ((await new NodeFileSystem(folder).exists("course.md")) ? folder : null),
      async make() {
        asked++;
        const made = await createGuideCourse({ guide: nodeGuide(), newId: () => "guide-plan", makeFolder: nodeCourseFolder(parent) });
        if (!made.ok) return { reason: made.reason };
        const folder = join(parent, made.folder);
        return { opened: folder, folder };
      },
    });
    opened = typeof result === "string" ? result : null;
  };
  const freshFolder = () => void (parent = mkdtempSync(join(tmpdir(), "studio-guide-")));

  Rule("The start screen shall offer to open the Studio guide, a Tutors course about Studio that Studio carries inside it.", ({ RuleScenario }) => {
    RuleScenario("The start screen", ({ Given, Then }) => {
      Given("this copy of Studio carries the guide", async () => expect((await nodeGuide().files()).length).toBeGreaterThan(50));
      Then("the start screen shall offer {string}", (_, words: string) => {
        // The start screen's own source: the button shows whenever the app is given the guide.
        const start = readFileSync("src/ui/components/StartScreen.svelte", "utf8");
        expect(start).toContain(`{#if onGuide}<button class="secondary" onclick={onGuide}>${words}</button>{/if}`);
        expect(readFileSync("src/ui/App.svelte", "utf8")).toContain("onGuide={tutors ? () => void home.guide() : studioGuide ?");
        expect(readFileSync("src/main.ts", "utf8")).toMatch(/ {4}studioGuide,\r?\n/);
      });
    });
  });

  Rule(
    "When the lecturer opens the Studio guide and Studio hasn't made it before, the Studio shall make the guide in a folder of its own through a plan, open it, and say that its changes touch none of the lecturer's own courses.",
    ({ RuleScenario }) => {
      RuleScenario("The first time", ({ Given, When, Then, And }) => {
        Given("Studio hasn't made the guide before", () => void (remembered = null));
        When("the lecturer opens the Studio guide and picks a folder for it", async () => (freshFolder(), await openTheGuide()));
        Then("the guide shall be made in the folder {string} through one plan", async (_, folder: string) => {
          expect(asked).toBe(1);
          const tree = await courseRules.buildTree(new NodeFileSystem(join(parent, folder)));
          expect(tree.title).toBe("Tutors Studio guide");
        });
        And("Studio shall open it and remember where it is", () => {
          expect(opened).toBe(join(parent, GUIDE_FOLDER));
          expect(remembered).toBe(opened);
        });
        And("Studio shall say {string}", (_, words: string) => {
          expect(GUIDE_NOTICE).toBe(words);
          expect(readFileSync("src/ui/App.svelte", "utf8")).toContain("opens(await studioGuide.open(), () => GUIDE_NOTICE)");
        });
      });
    },
  );

  Rule("When the lecturer opens the Studio guide and the folder Studio made it in is still there, the Studio shall open that folder as it is.", ({ RuleScenario }) => {
    RuleScenario("The guide again", ({ Given, When, Then, And }) => {
      Given("Studio made the guide before and the lecturer changed a page in it", async () => {
        freshFolder();
        await openTheGuide();
        writeFileSync(join(parent, GUIDE_FOLDER, "course.md"), "# My notes on Studio\n");
        asked = 0;
      });
      When("the lecturer opens the Studio guide", openTheGuide);
      Then("Studio shall open the same folder without asking for one", () => {
        expect(asked).toBe(0);
        expect(opened).toBe(join(parent, GUIDE_FOLDER));
      });
      And("the page shall keep the lecturer's change", () => expect(readFileSync(join(parent, GUIDE_FOLDER, "course.md"), "utf8")).toBe("# My notes on Studio\n"));
    });
  });

  Rule("If the folder Studio made the guide in has gone, then the Studio shall make the guide again in a folder the lecturer picks.", ({ RuleScenario }) => {
    RuleScenario("The guide's folder was deleted", ({ Given, When, Then }) => {
      Given("Studio made the guide before and its folder has since been deleted", async () => {
        freshFolder();
        await openTheGuide();
        rmSync(join(parent, GUIDE_FOLDER), { recursive: true });
        asked = 0;
      });
      When("the lecturer opens the Studio guide and picks a folder for it", openTheGuide);
      Then("the guide shall be made again there, and remembered there", async () => {
        expect(asked).toBe(1);
        expect(await new NodeFileSystem(join(parent, GUIDE_FOLDER)).exists("course.md")).toBe(true);
        expect(remembered).toBe(join(parent, GUIDE_FOLDER));
      });
    });
  });

  Rule(
    "When the command line is asked for a new course with --guide, the Studio shall make the Studio guide in a folder called tutors-studio-guide inside the folder named, and write nothing if that folder is already there.",
    ({ RuleScenario }) => {
      const run = async () => {
        lines = [];
        code = await runHeadlessGuide(
          (at) => ({ guide: nodeGuide(), newId: () => "guide-plan", makeFolder: nodeCourseFolder(at) }),
          [parent, "--guide"],
          (line) => lines.push(line),
        );
      };
      RuleScenario("The guide from a terminal", ({ Given, When, Then }) => {
        Given("an empty folder", freshFolder);
        When('the command line runs "new <folder> --guide"', run);
        Then("the folder shall hold {string}, a course called {string}", async (_, folder: string, title: string) => {
          expect(code).toBe(0);
          expect(lines).toEqual([`Created ${folder}.`, GUIDE_NOTICE]);
          expect((await courseRules.buildTree(new NodeFileSystem(join(parent, folder)))).title).toBe(title);
        });
      });
      RuleScenario("Never over a folder already there", ({ Given, And, When, Then }) => {
        Given("an empty folder", freshFolder);
        And("the command line has made the guide there", run);
        When('the command line runs "new <folder> --guide" again', async () => {
          writeFileSync(join(parent, GUIDE_FOLDER, "course.md"), "# Mine\n");
          await run();
        });
        Then("it shall say nothing was created, and exit with 1", () => {
          expect(code).toBe(1);
          expect(lines[0]).toMatch(/^Nothing was created/);
          expect(readFileSync(join(parent, GUIDE_FOLDER, "course.md"), "utf8")).toBe("# Mine\n");
        });
      });
    },
  );

  Rule("The Studio guide shall pass Tutors' checks with no errors and no warnings.", ({ RuleScenario }) => {
    RuleScenario("The guide is checked", ({ When, Then }) => {
      let findings: Awaited<ReturnType<typeof validate>> = [];
      When("Tutors' rules check the guide", async () => void (findings = await validate(new NodeFileSystem(GUIDE_SOURCE))));
      Then("they shall find nothing", () => expect(findings.map((finding) => `${finding.path}: ${finding.message}`)).toEqual([]));
    });
  });

  Rule("The Studio guide shall hold every kind of learning object the Tutors reference course holds.", ({ RuleScenario }) => {
    RuleScenario("Every kind", ({ When, Then, And }) => {
      const kinds = () => new Set(tree.map((node) => node.kind));
      const files = () => tree.flatMap((node) => node.files.map((file) => file.name));
      When("the guide is read as Tutors reads it", async () => void (tree = await nodes()));
      Then("it shall hold a talk, a lab, a note, a notebook, a quiz, a tutorial, a web link, a GitHub link, an archive, a video, a podcast and a whiteboard", () => {
        for (const kind of ["talk", "lab", "note", "notebook", "quiz", "tutorial", "web", "github", "archive", "podcast", "whiteboard"]) expect(kinds()).toContain(kind);
        expect(files()).toContain("videoid");
        expect(files()).toContain("talk.marp");
        expect(files().some((name) => name.endsWith(".pdf"))).toBe(true);
        expect(files().some((name) => name.endsWith(".ipynb"))).toBe(true);
        expect(files().some((name) => name.endsWith(".excalidraw"))).toBe(true);
      });
      And("it shall hold a unit, a side unit, a panel note, a panel talk and a panel video", () => {
        for (const kind of ["unit", "side", "panelnote", "paneltalk", "panelvideo"]) expect(kinds()).toContain(kind);
      });
      And("it shall hide one week behind a PIN, and have a calendar", () => {
        const properties = readFileSync(join(GUIDE_SOURCE, "properties.yaml"), "utf8");
        expect(properties).toMatch(/ignore:\r?\n {2}- topic-09-course-team/);
        expect(properties).toMatch(/ignorepin: \d+/);
        expect(readFileSync(join(GUIDE_SOURCE, "calendar.yaml"), "utf8")).toMatch(/weeks:/);
      });
    });
  });

  Rule(
    "The Studio guide shall walk a lecturer through Studio on two paths, everyday and advanced, the advanced one covering Advanced mode, AI agents, the command line and a development copy of Tutors.",
    ({ RuleScenario }) => {
      RuleScenario("The advanced path", ({ When, Then }) => {
        When("the guide is read as Tutors reads it", async () => void (tree = await nodes()));
        Then('its week "Week 6: Advanced Studio" shall hold "Advanced mode", "Configuring AI agents", "Studio from a terminal" and "A development version of Tutors"', () => {
          const week = tree.find((node) => node.kind === "topic" && titleOf(node) === "Week 6: Advanced Studio");
          expect(week).toBeDefined();
          const titles = week?.children.map(titleOf) ?? [];
          for (const title of ["Advanced mode", "Configuring AI agents", "Studio from a terminal", "A development version of Tutors"]) expect(titles).toContain(title);
        });
      });
    },
  );

  Rule("If a page of the Studio guide plays a video, then the Studio guide shall carry no note on that page that its video is still to come.", ({ RuleScenario }) => {
    RuleScenario("A video recorded", ({ When, Then }) => {
      let read = new Map<string, string>();
      When("every page of the guide is read", async () => void (read = await pages()));
      Then("no page that plays a video shall say its video is to come", () => {
        const both = [...read].filter(([, text]) => text.includes("::video[") && text.includes(VIDEO_TO_COME)).map(([path]) => path);
        expect(both).toEqual([]);
        // The notes are there to find: each marks its slot for the course team's list.
        expect([...read.values()].filter((text) => text.includes(VIDEO_TO_COME)).length).toBeGreaterThan(5);
      });
    });
  });
});
