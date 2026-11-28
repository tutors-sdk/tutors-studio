import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import { runHeadless } from "../../src/adapters/cli/headless/headless.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { removable } from "../../src/domain/arrange.ts";
import type { CourseFolder } from "../../src/domain/course-map.ts";
import { BIN_FOLDER } from "../../src/domain/history.ts";

const feature = await loadFeature("spec/features/removing.feature");

describeFeature(feature, ({ Rule }) => {
  let fs: MemoryFileSystem;
  let before: Record<string, string>;
  let lines: string[];
  let authoring: ReturnType<typeof createAuthoring>;

  const course = () => {
    fs = new MemoryFileSystem({
      "course.md": "# Web Development\n",
      "properties.yaml": "credits: Leigh\n",
      "netlify.toml": '[build]\n  publish = "json"\n',
      "topic-01/topic.md": "---\nicon:\n  type: fluent-emoji:books\n---\n# Week 1\n",
      "topic-01/talk-01-html/talk.md": "# HTML\n",
      "topic-01/talk-01-html/slides.pdf": "%PDF",
      "topic-01/talk-01-html/talk.png": "PNG",
      "topic-01/note-01-reading/note.md": "# Reading\n\n![A diagram](img/diagram.png)\n",
      "topic-01/note-01-reading/img/diagram.png": "PNG",
      "drafts/old-slides.pdf": "%PDF",
      [`${BIN_FOLDER}/talk-00-old/talk.md`]: "# Old\n",
    });
    before = fs.snapshot();
    authoring = createAuthoring({
      fs,
      rules: courseRules,
      assistant: noAssistant,
      telemetry: new LocalTelemetry(),
      newId: () => `plan-${Math.random()}`,
    });
  };
  const given = "a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures";
  const run =
    (command: string) =>
    async (_: unknown, target = "") => {
      lines = [];
      await runHeadless(authoring, command, (line) => lines.push(line), target);
    };
  const arranges = run("arrange");
  const printed = (_: unknown, line: string) => expect(lines, lines.join(" / ")).toContain(line);
  const has = (_: unknown, path: string) => expect(Object.keys(fs.snapshot())).toContain(path);
  const hasNo = (_: unknown, path: string) => expect(Object.keys(fs.snapshot())).not.toContain(path);
  const paths = (folder: CourseFolder): string[] => [folder.path, ...folder.children.flatMap(paths)];

  Rule("The Studio shall offer Remove to the bin for every week, unit, item and folder the course map shows, other than the course itself and the bin.", ({ RuleScenario }) => {
    RuleScenario("Everything on the map but the course can be removed", ({ Given, Then, And }) => {
      Given(given, course);
      Then("every folder on the course map but the course shall offer Remove", async () => {
        const shown = paths(await courseRules.buildTree(fs)).filter((path) => path !== "" && !path.startsWith(BIN_FOLDER));
        expect(shown).toEqual(expect.arrayContaining(["topic-01", "topic-01/talk-01-html", "topic-01/note-01-reading/img", "drafts"]));
        for (const path of shown) expect(removable(path), path).toBe(true);
      });
      And("the course and the bin shall not offer Remove", () => {
        expect(removable("")).toBe(false);
        expect(removable(BIN_FOLDER)).toBe(false);
        expect(removable(`${BIN_FOLDER}/talk-00-old`)).toBe(false);
      });
    });
  });

  Rule(
    "When a lecturer removes a folder Tutors leaves out or doesn't know, the Studio shall show a plan that moves it, with everything in it, into the course's bin and deletes nothing.",
    ({ RuleScenario }) => {
      RuleScenario("A folder Tutors leaves out removed", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer arranges {string}", arranges);
        Then("the command shall print {string}", printed);
        And("the course shall have {string}", has);
        And("the course shall have no {string}", hasNo);
      });
      RuleScenario("A folder of pictures inside a note removed", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer arranges {string}", arranges);
        Then("the course shall have {string}", has);
        And("the course shall have {string}", has);
      });
    },
  );

  Rule("The Studio shall list the pages and the other files directly in the folder on screen, each with Remove.", ({ RuleScenario }) => {
    RuleScenario("A lecture's page and slides", ({ Given, When, Then, And }) => {
      Given(given, course);
      When("the lecturer lists the files in {string}", run("files"));
      Then("the command shall print {string}", printed);
      And("the command shall print {string}", printed);
    });
  });

  Rule("When a lecturer removes a page or a file, the Studio shall show a plan that moves only that file into the course's bin and deletes nothing.", ({ RuleScenario }) => {
    RuleScenario("A lecture's slides removed", ({ Given, When, Then, And }) => {
      Given(given, course);
      When("the lecturer arranges {string}", arranges);
      Then("the command shall print {string}", printed);
      And("the course shall have {string}", has);
      And("the course shall still have {string}", has);
    });
    RuleScenario("The removed slides put back", ({ Given, When, And, Then }) => {
      Given(given, course);
      When("the lecturer arranges {string}", arranges);
      And("the lecturer undoes the latest change", run("undo"));
      Then("the course shall have {string}", has);
    });
  });

  Rule(
    "When a lecturer asks for the usual icon on a card, the Studio shall show a plan that moves the card's picture to the bin and takes any icon out of the card's settings.",
    ({ RuleScenario }) => {
      RuleScenario("A lecture's picture taken away", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer asks for the usual icon on {string}", run("picture-off"));
        Then("the command shall print {string}", printed);
        And("the course shall have {string}", has);
        And("the card for {string} shall show the usual icon", async (_, folder: string) => expect(await authoring.cardPicture(folder)).toEqual({ kind: "usual" }));
      });
      RuleScenario("A week's icon taken away", ({ Given, When, Then }) => {
        Given(given, course);
        When("the lecturer asks for the usual icon on {string}", run("picture-off"));
        Then("{string} shall read {string}", (_, path: string, text: string) => expect(fs.snapshot()[path]).toBe(text.replace(/\\n/g, "\n")));
      });
    },
  );

  Rule("If a lecturer asks for the usual icon on a card that already shows it, then the Studio shall change nothing and say there is no picture to remove.", ({ RuleScenario }) => {
    RuleScenario("A reading already shows the usual icon", ({ Given, When, Then, And }) => {
      Given(given, course);
      When("the lecturer asks for the usual icon on {string}", run("picture-off"));
      Then("the command shall print {string}", printed);
      And("the course shall be as it was", () => expect(fs.snapshot()).toEqual(before));
    });
  });
});
