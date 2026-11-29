import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { runHandOff, runHeadless, runHeadlessLoad, runHeadlessNew } from "../../src/adapters/cli/headless/headless.ts";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { NodeFileSystem, nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { gitPublish } from "../../src/adapters/publish/git/git-publish.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import type { FileSystemPort } from "../../src/application/ports/file-system.ts";
import { applyPlan, type Applied } from "../../src/application/use-cases/apply-plan.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { createHandOff } from "../../src/application/use-cases/hand-off.ts";
import { BIN_FOLDER } from "../../src/domain/history.ts";
import type { FileOp } from "../../src/domain/plan.ts";
import { FakeGit } from "../../tests/support/fake-git.ts";

const feature = await loadFeature("spec/features/bin.feature");

const course = (gitignore: string, extra: Record<string, string> = {}) =>
  new MemoryFileSystem({
    "course.md": "# Web Development\n",
    "netlify.toml": '[build]\n  publish = "json"\n',
    ".gitignore": gitignore,
    "topic-01/topic.md": "# Week 1\n",
    "topic-01/talk-01-html/talk.md": "# HTML\n",
    "topic-01/talk-01-html/slides.pdf": "%PDF",
    ...extra,
  });

const write = (root: string, files: Record<string, string>) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
};

/** Every file path under a folder, not following a link into a folder. */
const filesUnder = (root: string, dir = ""): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    return entry.isDirectory() ? filesUnder(root, path) : [path];
  });

describeFeature(feature, ({ Rule, AfterEachScenario }) => {
  let fs: FileSystemPort;
  let memory: MemoryFileSystem;
  let before: Record<string, string>;
  let git: FakeGit;
  let lines: string[];
  let scratch: string | null = null;
  let made: string;
  let applied: Applied;
  let ownBefore: string[];
  let own: string;
  let root: string;

  AfterEachScenario(() => {
    if (scratch !== null) rmSync(scratch, { recursive: true, force: true });
    scratch = null;
  });

  const authoring = () => createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => `plan-${Math.random()}` });
  let session: ReturnType<typeof authoring>;
  const inMemory = (files: MemoryFileSystem) => {
    memory = files;
    fs = files;
    before = memory.snapshot();
    git = new FakeGit();
    session = authoring();
    lines = [];
  };
  const say = (line: string) => lines.push(line);
  const handOff = () => createHandOff({ fs, rules: courseRules, git: gitPublish(git, "/home/lecturer/web-dev"), telemetry: new LocalTelemetry(), newId: () => "plan-ignore" });
  const pushes = async (_: unknown, message: string) => {
    lines = [];
    await runHandOff(handOff(), session, "push", say, message);
  };
  const printed = (_: unknown, line: string) => expect(lines, lines.join(" / ")).toContain(line);
  const printedSaying = (_: unknown, part: string) =>
    expect(
      lines.some((line) => line.includes(part)),
      lines.join(" / "),
    ).toBe(true);
  const emptiesBin = async () => {
    lines = [];
    await runHeadless(session, "empty-bin", say);
  };
  const binHolding = (_: unknown, ...names: string[]) => inMemory(course("json/\n/.tutors-bin/\n", Object.fromEntries(names.map((name) => [`${BIN_FOLDER}/${name}`, name]))));
  const scratchDir = () => (scratch = mkdtempSync(join(tmpdir(), "studio-bin-")));
  const madeIgnore = () => readFileSync(join(made, ".gitignore"), "utf8").split(/\r?\n/);
  const applies = async (ops: FileOp[]) => {
    applied = await applyPlan(fs, { id: "plan-delete", summary: "Delete", ops });
  };
  const refusedAs = (_: unknown, kind: string) => {
    expect(applied.ok).toBe(false);
    expect(applied.ok ? "" : applied.reason).toContain(`(${kind})`);
  };
  const unchanged = () => expect(memory.snapshot()).toEqual(before);

  Rule("The Studio shall write /.tutors-bin/ into the .gitignore of every course it makes and into the standard setup a course without it gets.", ({ RuleScenario }) => {
    RuleScenario("A new course leaves its bin out of git", ({ When, Then, And }) => {
      When("the lecturer makes a new course {string}", async (_, name: string) => {
        const parent = scratchDir();
        let n = 0;
        expect(
          await runHeadlessNew(
            (p) => ({ rules: courseRules, newId: () => `plan-${++n}`, makeFolder: nodeCourseFolder(p) }),
            [parent, "--name", name],
            () => {},
          ),
        ).toBe(0);
        made = join(parent, readdirSync(parent)[0]);
      });
      Then("the new course's .gitignore shall leave out {string}", (_, line: string) => expect(madeIgnore()).toContain(line));
      And("the new course's .gitignore shall leave out {string}", (_, line: string) => expect(madeIgnore()).toContain(line));
    });

    RuleScenario("A course of material leaves its bin out of git", ({ When, Then }) => {
      When("the lecturer loads a folder of material as a new course {string}", async (_, name: string) => {
        const parent = scratchDir();
        const material = join(parent, "material");
        lines = [];
        write(material, { "week-1/talk-1-intro.pdf": "%PDF" });
        let n = 0;
        const code = await runHeadlessLoad(
          new NodeFileSystem(material),
          (p) => ({ rules: courseRules, newId: () => `plan-${++n}`, makeFolder: nodeCourseFolder(p) }),
          [parent, "--name", name],
          say,
        );
        expect(code, lines.join(" / ")).toBe(0);
        made = join(
          parent,
          readdirSync(parent).find((entry) => entry !== "material")!,
        );
      });
      Then("the new course's .gitignore shall leave out {string}", (_, line: string) => expect(madeIgnore()).toContain(line));
    });
  });

  Rule("If the course's .gitignore does not leave out the bin, then the Studio shall commit nothing and offer the plan that adds it.", ({ RuleScenario }) => {
    RuleScenario("A course whose .gitignore leaves out only json", ({ Given, When, Then, And }) => {
      Given("a course in a git repository whose .gitignore leaves out only {string}", (_, line: string) => inMemory(course(`${line}\n`)));
      When("the lecturer pushes with the message {string}", pushes);
      Then("the command shall print a line saying {string}", printedSaying);
      And("git shall have changed nothing", () => expect(git.writes).toEqual([]));
      When("the lecturer accepts the plan that leaves the build and the bin out of git", async () => {
        expect(await runHandOff(handOff(), session, "ignore-build", () => {})).toBe(0);
      });
      Then("the course's .gitignore shall hold {string} once and {string} once", (_, build: string, bin: string) => {
        const ignore = memory.snapshot()[".gitignore"].split("\n");
        expect(ignore.filter((line) => line === build)).toHaveLength(1);
        expect(ignore.filter((line) => line === bin)).toHaveLength(1);
      });
      And("a push with the message {string} shall now succeed", async (_, message: string) => {
        expect(await runHandOff(handOff(), session, "push", () => {}, message)).toBe(0);
        expect(git.writes.at(-1)).toBe("git push -u origin HEAD");
      });
    });
  });

  Rule(
    "When a lecturer pushes a course whose bin was committed before, the Studio shall take the bin off git's list and leave its files in the course folder.",
    ({ RuleScenario }) => {
      RuleScenario("A bin committed before Studio left it out", ({ Given, When, Then, And }) => {
        Given("a course in a git repository whose bin holds {string}", binHolding);
        When("the lecturer pushes with the message {string}", pushes);
        Then("git shall first have run {string}", (_, call: string) => expect(git.writes[0]).toBe(`git ${call}`));
        And("the course shall still have {string}", (_, path: string) => expect(Object.keys(memory.snapshot())).toContain(path));
      });
    },
  );

  Rule("When a lecturer asks to empty the bin, the Studio shall show a plan that says how many files it deletes and that they can't be put back.", ({ RuleScenario }) => {
    RuleScenario("Two removed things in the bin", ({ Given, When, Then, And }) => {
      Given("a course whose bin holds {string} and {string}", binHolding);
      When("the lecturer asks to empty the bin", emptiesBin);
      Then("the command shall print {string}", printed);
      And("the command shall print a line saying {string}", printedSaying);
    });

    RuleScenario("An empty bin", ({ Given, When, Then }) => {
      Given("a course with nothing in its bin", () => inMemory(course("json/\n/.tutors-bin/\n")));
      When("the lecturer asks to empty the bin", emptiesBin);
      Then("the command shall print {string}", printed);
    });

    RuleScenario("Emptying the bin isn't in Changes as something to put back", ({ Given, When, And, Then }) => {
      Given("a course whose bin holds {string} and {string}", binHolding);
      When("the lecturer asks to empty the bin", emptiesBin);
      And("the lecturer puts back the latest change", async () => {
        lines = [];
        await runHeadless(session, "undo", say);
      });
      Then("the command shall print {string}", printed);
    });
  });

  Rule(
    "When a lecturer accepts emptying the bin, the Studio shall delete everything inside the course's bin, taking a link as itself, and nothing outside it.",
    ({ RuleScenario }) => {
      RuleScenario("Everything in the bin goes, and the course stays", ({ Given, When, Then, And }) => {
        Given("a course on disk whose bin holds a removed lecture, a removed file and a link to the lecturer's own folder", () => {
          const parent = scratchDir();
          root = join(parent, "course");
          own = join(parent, "my-material");
          write(own, { "slides.pdf": "%PDF mine", "week-1/notes.md": "# Mine" });
          write(root, {
            "course.md": "# Web Development\n",
            "topic-01/topic.md": "# Week 1\n",
            "topic-01/talk-01-html/talk.md": "# HTML\n",
            [`${BIN_FOLDER}/talk-00-old/talk.md`]: "# Old\n",
            [`${BIN_FOLDER}/talk-00-old/img/a.png`]: "PNG",
            [`${BIN_FOLDER}/old-slides.pdf`]: "%PDF",
          });
          try {
            symlinkSync(own, join(root, BIN_FOLDER, "my-material"), "junction");
          } catch {
            // Windows without Developer Mode: the bin holds no link, and the rest still applies.
          }
          ownBefore = filesUnder(own).map((path) => `${path}:${readFileSync(join(own, path), "utf8")}`);
          fs = new NodeFileSystem(root);
          session = authoring();
        });
        When("the lecturer asks to empty the bin", async () => {
          await emptiesBin();
          expect(
            lines.some((line) => line.startsWith("Done:")),
            lines.join(" / "),
          ).toBe(true);
        });
        Then("the bin shall be empty", () => expect(readdirSync(join(root, BIN_FOLDER))).toEqual([]));
        And("the course's week and lecture shall be as they were", () =>
          expect(filesUnder(root).filter((path) => !path.startsWith(BIN_FOLDER))).toEqual(["course.md", "topic-01/talk-01-html/talk.md", "topic-01/topic.md"]),
        );
        And("the lecturer's own folder shall be as it was", () => expect(filesUnder(own).map((path) => `${path}:${readFileSync(join(own, path), "utf8")}`)).toEqual(ownBefore));
      });
    },
  );

  Rule(
    "If a plan would delete anything outside the course's bin, or delete and change other files in one go, then the Studio shall refuse it whole before anything changes.",
    ({ RuleScenario }) => {
      RuleScenario("A delete outside the bin", ({ Given, When, Then, And }) => {
        Given("a course whose bin holds {string} and {string}", binHolding);
        When("a plan to delete {string} is applied", (_, path: string) => applies([{ op: "delete", path }]));
        Then("it shall be refused as {string}", refusedAs);
        And("the course shall be unchanged", unchanged);
      });

      RuleScenario("The bin itself", ({ Given, When, Then, And }) => {
        Given("a course whose bin holds {string} and {string}", binHolding);
        When("a plan to delete {string} is applied", (_, path: string) => applies([{ op: "delete", path }]));
        Then("it shall be refused as {string}", refusedAs);
        And("the course shall be unchanged", unchanged);
      });

      RuleScenario("A delete beside a write", ({ Given, When, Then, And }) => {
        Given("a course whose bin holds {string} and {string}", binHolding);
        When("a plan to delete {string} and write {string} is applied", (_, path: string, written: string) =>
          applies([
            { op: "delete", path },
            { op: "write", path: written, content: new TextEncoder().encode("# New\n") },
          ]),
        );
        Then("it shall be refused as {string}", refusedAs);
        And("the course shall be unchanged", unchanged);
      });
    },
  );
});
