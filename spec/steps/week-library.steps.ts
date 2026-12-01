import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { NodeFileSystem, nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { nodeLibrary } from "../../src/adapters/library/node/node-library.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { runBorrow, runHeadlessNew, runLibrary } from "../../src/adapters/cli/headless/headless.ts";
import { borrowPlaces, repicked, type Picked } from "../../src/domain/borrow.ts";
import { buildCourseMap, type MapNode } from "../../src/domain/course-map.ts";
import type { LibraryItem } from "../../src/domain/library.ts";
import { MemorySettings } from "../../src/adapters/settings/memory/memory-settings.ts";
import { createRecentCourses } from "../../src/application/use-cases/recent-courses.ts";
import { RecentList } from "../../src/ui/recent-list.svelte.ts";
import { addPicksTo, libraryTargets } from "../../src/ui/week-library.ts";
import type { OpenedCourse } from "../../src/ui/app-props.ts";

const feature = await loadFeature("spec/features/week-library.feature");

/** Every file under a folder with its bytes, so a folder can be compared before and after. */
const snapshot = (root: string, dir = ""): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    return entry.isDirectory() ? snapshot(root, path) : [`${path}:${readFileSync(join(root, path), "utf8")}`];
  });

/** A course Studio makes (weeks of a lecture and a lab), at `at`. */
async function newCourse(name: string, weeks: number, at: string) {
  const scratch = mkdtempSync(join(tmpdir(), "studio-week-library-new-"));
  let n = 0;
  await runHeadlessNew(
    (p) => ({ rules: courseRules, newId: () => `plan-${++n}`, makeFolder: nodeCourseFolder(p) }),
    [scratch, "--name", name, "--weeks", String(weeks)],
    () => {},
  );
  mkdirSync(dirname(at), { recursive: true });
  renameSync(join(scratch, readdirSync(scratch)[0]), at);
  rmSync(scratch, { recursive: true, force: true });
}

describeFeature(feature, ({ Background, Rule, AfterEachScenario }) => {
  let library: string;
  let mine: string;
  let lines: string[];
  let found: string[];
  let before: string[];
  let page = "";
  let picked: Picked;
  let map: MapNode;

  AfterEachScenario(() => [library, mine].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  const course = () => join(mine, "mobile");
  const searches = async (_: unknown, words: string) => {
    lines = [];
    await runLibrary({ library: nodeLibrary, rules: courseRules }, [library, "--find", words], (line) => lines.push(line));
    // The matches, each ending with the pick that borrows it.
    found = lines.filter((line) => / \([^()]*:[^()]*\)$/.test(line));
  };
  const SEARCHES = "the lecturer searches the library for {string}";
  const prints = (_: unknown, line: string) => expect(lines).toContain(line);
  const weekPage = () => {
    // The week's page shows the panel on a week students will see, whenever Studio has a library to search.
    const detail = readFileSync("src/ui/components/NodeDetail.svelte", "utf8");
    expect(detail).toContain(`{#if library && arrange && node.kind === "topic" && !node.excluded}`);
    expect(detail).toContain(`<WeekLibraryPanel {library} week={node.path} name={heading} />`);
    expect(readFileSync("src/ui/App.svelte", "utf8")).toContain("library={weekLibraryOf(library, course, session)}");
    page = readFileSync("src/ui/components/WeekLibrary.svelte", "utf8");
  };
  const item = (path: string, kind: string, title: string): LibraryItem => ({ path, kind, title });
  const from = () => ({ library, path: "web-dev", title: "Web Development" });
  const week2 = item("unit-1/topic-02", "topic", "Week 2");
  const lab1 = item("unit-1/topic-01/lab-01", "lab", "Week 1 lab");

  Background(({ Given, And }) => {
    Given("a library folder holding a new course {string} at {string}", async (_, name: string, at: string) => {
      library = mkdtempSync(join(tmpdir(), "studio-week-library-"));
      mine = mkdtempSync(join(tmpdir(), "studio-week-library-mine-"));
      lines = [];
      await newCourse(name, 2, join(library, at));
    });
    And("a course of my own, {string}, with {int} weeks", (_, name: string, weeks: number) => newCourse(name, weeks, course()));
  });

  Rule(
    "While a week of an open course is shown and the Studio has a library, the Studio shall offer Add from your library on the week, which searches the library by name and adds what it finds to that week.",
    ({ RuleScenario }) => {
      RuleScenario("A week's page offers the library", ({ Given, Then }) => {
        Given("the page of a week, with a library", weekPage);
        Then("it shall offer {string} on a week that students will see", (_, words: string) => expect(page).toContain(`onclick={show}>${words}</button>`));
      });
    },
  );

  Rule(
    "When the lecturer types words into a week's library search, the Studio shall list the weeks and items of ready library courses whose names have a word starting with each word typed, titles that start with the words first, at most 25, each with its week and course.",
    ({ RuleScenario }) => {
      RuleScenario("Searching by the start of words", ({ When, Then, And }) => {
        When(SEARCHES, searches);
        Then("the command shall print {string}", prints);
        And("the command shall print {string}", prints);
      });
      RuleScenario("A title that starts with the words comes first", ({ When, Then, And }) => {
        When(SEARCHES, searches);
        Then("the first match shall be {string}", (_, line: string) => expect(found[0]).toBe(line));
        And("the command shall print {string}", prints);
      });
      RuleScenario("Nothing called that", ({ When, Then }) => {
        When(SEARCHES, searches);
        Then("the command shall say nothing in the library is called {string}", (_, words: string) =>
          expect(lines).toContain(`Nothing in your library is called "${words}". Try fewer or shorter words.`),
        );
      });
    },
  );

  Rule(
    "When the lecturer presses Add to this week on something found in a week's library search, the Studio shall copy it into that week and save it at once, saying what it copied and that Changes can put it back.",
    ({ RuleScenario }) => {
      RuleScenario("A lab found by name, added to week 2", ({ When, And, Then }) => {
        When(SEARCHES, searches);
        And("adds the first match to {string} of {string}", async (_, week: string) => {
          before = snapshot(library);
          const pick = /\(([^()]*)\)$/.exec(found[0])![1];
          lines = [];
          let n = 0;
          const code = await runBorrow(
            { library: nodeLibrary, rules: courseRules, newId: () => `plan-${++n}`, today: () => "2026-11-30", course: (folder) => new NodeFileSystem(folder) },
            [course(), "--from", library, "--pick", `${pick}@${week}`],
            (line) => lines.push(line),
          );
          expect(code, lines.join("\n")).toBe(0);
        });
        Then("the command shall also print a line starting {string}", (_, start: string) => expect(lines.some((line) => line.startsWith(start))).toBe(true));
        And("{string} shall hold {string}", (_, _course: string, path: string) => expect(readFileSync(join(course(), path), "utf8")).not.toBe(""));
        And("the library folder shall be as it was", () => expect(snapshot(library)).toEqual(before));
      });
    },
  );

  Rule("While the Studio has never looked through the lecturer's library folders, a week's library search shall say so and offer to look through them now.", ({ RuleScenario }) => {
    RuleScenario("A library never looked through", ({ Given, Then }) => {
      Given("the page of a week, with a library", weekPage);
      Then("it shall say {string} and offer {string}", (_, says: string, offer: string) => {
        expect(page).toContain(`{:else if found === null}`);
        expect(page).toContain(`{looking ?? "${says}"}`);
        expect(page).toContain(`onclick={look}>${offer}</button>`);
      });
    });
  });

  Rule(
    "When the lecturer chooses one of their courses, or a new course, in the library's Add picks to, the Studio shall add picks to that course and keep every pick made so far, each placed where that course can take it.",
    ({ RuleScenario }) => {
      RuleScenario("From a new course to one of mine, and back", ({ Given, When, Then, And }) => {
        Given("the lecturer picked week 2 and the week 1 lab of {string} for a new course", () => {
          picked = {
            picks: [
              { course: from(), item: week2, week: 1 },
              { course: from(), item: lab1, week: 1 },
            ],
            borrowed: [],
          };
        });
        When("the lecturer chooses {string} in Add picks to", async (_, chosen: string) => {
          if (chosen === "A new course") return void (picked = repicked(picked, null));
          const fs = new NodeFileSystem(course());
          map = buildCourseMap(await courseRules.buildTree(fs), await courseRules.validate(fs));
          picked = repicked(picked, map);
        });
        Then("week 2 shall go in {string} and the lab in {string}", (_, week: string, lab: string) => {
          expect(picked.picks).toEqual([]);
          const label = (kind: string, folder: string) => borrowPlaces(map, kind).find((place) => place.folder === folder)?.label;
          expect(picked.borrowed.map((pick) => label(pick.item.kind, pick.into))).toEqual([week, lab]);
        });
        And("the lecturer chooses {string} in Add picks to", (_, chosen: string) => {
          expect(chosen).toBe("A new course");
          picked = repicked(picked, null);
        });
        And("week 2 shall go in week 1 of the new course and the lab in week 1", () => {
          expect(picked.borrowed).toEqual([]);
          expect(picked.picks.map((pick) => [pick.item.title, pick.week])).toEqual([
            ["Week 2", 1],
            ["Week 1 lab", 1],
          ]);
        });
      });
    },
  );

  Rule(
    "When the lecturer opens Your library with a course open, the Studio shall offer in Add picks to every course on the lecturer's list of courses as well as a new course, with the open course chosen.",
    ({ RuleScenario }) => {
      let recentList: RecentList;
      let opened: OpenedCourse;
      RuleScenario("A course reopened when Studio starts", ({ Given, When, Then }) => {
        Given("Studio reopened {string} as it started, and the lecturer's courses are {string} and {string}", (_, open: string, first: string, second: string) => {
          const recents = createRecentCourses(new MemorySettings({ recentCourses: [`/courses/${first}`, `/courses/${second}`] }));
          // The start screen never showed, so the list was never read (the bug: Add picks to offered only the open course).
          recentList = new RecentList({ list: () => recents.list(), forget: recents.forget, restore: recents.restore, open: async () => null });
          opened = { key: `/courses/${open}`, name: open } as OpenedCourse;
        });
        When("the lecturer opens Your library", async () => {
          // Opening the library reads the lecturer's courses again, as App.svelte's openLibrary does.
          const app = readFileSync("src/ui/App.svelte", "utf8");
          expect(app).toMatch(/const openLibrary = \(\) => \([^\n]*recentList\.refresh\(\)[^\n]*\(libraryOpen = true\)\);/);
          await recentList.refresh();
        });
        Then("Add picks to shall offer {string}, {string} and {string}, with {string} chosen", (_, a: string, b: string, c: string, chosen: string) => {
          const { courses } = libraryTargets({ course: opened, session: null, view: null, courses: recentList.courses, choose: () => {} });
          const offered = addPicksTo(courses, true);
          expect(offered.options.map((option) => option.label)).toEqual([a, b, c]);
          expect(offered.options.find((option) => option.value === offered.chosen)?.label).toBe(chosen);
        });
      });
    },
  );
});
