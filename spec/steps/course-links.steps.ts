import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { nodeLibrary } from "../../src/adapters/library/node/node-library.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { runCompose, runHeadlessNew, runLibrary } from "../../src/adapters/cli/headless/headless.ts";
import { searchLibrary } from "../../src/application/use-cases/library.ts";
import { lendable, linkedCourse, type Library } from "../../src/domain/library.ts";

const feature = await loadFeature("spec/features/course-links.feature");

/** A course Studio makes (two weeks of a lecture and a lab), at `at`. */
async function newCourse(name: string, at: string) {
  const scratch = mkdtempSync(join(tmpdir(), "studio-links-new-"));
  let n = 0;
  await runHeadlessNew(
    (p) => ({ rules: courseRules, newId: () => `plan-${++n}`, makeFolder: nodeCourseFolder(p) }),
    [scratch, "--name", name, "--weeks", "2"],
    () => {},
  );
  mkdirSync(dirname(at), { recursive: true });
  renameSync(join(scratch, readdirSync(scratch)[0]), at);
  rmSync(scratch, { recursive: true, force: true });
}

describeFeature(feature, ({ Background, Rule, AfterEachScenario }) => {
  let library: string;
  let parent: string;
  let lines: string[];

  AfterEachScenario(() => [library, parent].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  const search = async (...args: string[]) => {
    lines = [];
    await runLibrary({ library: nodeLibrary, rules: courseRules }, [library, ...args], (line) => lines.push(line));
  };
  const items = () => search("--items");
  const ITEMS = "the lecturer searches the library for items";

  Background(({ Given, And }) => {
    Given(
      "a library folder holding a new course {string} at {string} whose module unit links {string} to {string}",
      async (_, name: string, at: string, title: string, url: string) => {
        library = mkdtempSync(join(tmpdir(), "studio-links-library-"));
        parent = mkdtempSync(join(tmpdir(), "studio-links-made-"));
        await newCourse(name, join(library, at));
        mkdirSync(join(library, at, "side", "web-02"));
        writeFileSync(join(library, at, "side", "web-02", "web.md"), `# ${title}\n`);
        writeFileSync(join(library, at, "side", "web-02", "weburl"), `${url}\n`);
      },
    );
    And("a new course {string} at {string} in the same library folder", (_, name: string, at: string) => newCourse(name, join(library, at)));
  });

  Rule(
    "While a web item of a library course links to another Tutors course, the Studio shall show it as a link to that course and offer neither it nor a week or unit holding it to pick.",
    ({ RuleScenario }) => {
      RuleScenario("The portfolio's card, and the unit holding it", ({ When, Then }) => {
        When(ITEMS, items);
        Then("the command shall list {string} and {string}", (_, a: string, b: string) => expect(lines).toEqual(expect.arrayContaining([a, b])));
      });
      RuleScenario("A week's library search leaves the card out", ({ When, Then }) => {
        When("the lecturer searches the library for {string}", (_, words: string) => search("--find", words));
        Then("the command shall say nothing in the library is called {string}", (_, words: string) =>
          expect(lines).toContain(`Nothing in your library is called "${words}". Try fewer or shorter words.`),
        );
      });
    },
  );

  Rule(
    "When the lecturer chooses a link to another course that is in the library, the Studio shall show that course's weeks, lectures and labs to pick from.",
    ({ RuleScenario }) => {
      RuleScenario("The card opens the course in the library", ({ When, Then }) => {
        let found: Library;
        When(ITEMS, async () => {
          found = await searchLibrary({ library: nodeLibrary, rules: courseRules }, [library]);
        });
        Then("the card {string} shall open {string}, whose {string} can be picked", (_, card: string, title: string, item: string) => {
          const link = found.courses.flatMap((course) => course.items).find((one) => one.title === card);
          expect(link?.linksTo).toBe("edeleastar-patterns");
          const opened = linkedCourse(found.courses, link!.linksTo!);
          expect(opened?.title).toBe(title);
          expect(opened?.items.find((one) => one.title === item && lendable(one))).toBeTruthy();
        });
      });
    },
  );

  Rule(
    "If a lecturer picks a link to another course, or a week or unit holding one, then the Studio shall copy nothing and say to pick its lectures and labs from that course.",
    ({ RuleScenario }) => {
      RuleScenario("Picking the card", ({ When, Then, And }) => {
        When("the lecturer composes {string} from {string}", async (_, name: string, pick: string) => {
          lines = [];
          let n = 0;
          await runCompose(
            { library: nodeLibrary, rules: courseRules, newId: () => `plan-${++n}`, today: () => "2026-11-30", makeFolder: nodeCourseFolder },
            [parent, "--name", name, "--weeks", "1", "--from", library, "--pick", pick],
            (line) => lines.push(line),
          );
        });
        Then("the command shall print a line starting {string}", (_, start: string) =>
          expect(
            lines.some((line) => line.startsWith(start)),
            lines.join("\n"),
          ).toBe(true),
        );
        And("no course shall have been made", () => expect(readdirSync(parent)).toEqual([]));
      });
    },
  );
});
