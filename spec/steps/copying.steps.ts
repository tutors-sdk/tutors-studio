import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { runHeadless, runHeadlessLoad, runPicture } from "../../src/adapters/cli/headless/headless.ts";
import { NodeFileSystem, nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { memoryOwnFiles } from "../../src/adapters/own-files/memory/memory-own-files.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { createMyFiles } from "../../src/application/use-cases/my-files.ts";
import { BIN_FOLDER } from "../../src/domain/history.ts";

const feature = await loadFeature("spec/features/copying.feature");

const write = (root: string, files: Record<string, string>) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
};

/** Every file under a folder with its bytes, its inode and whether it is a link: the whole of what Studio must leave alone. */
const snapshot = (root: string, dir = ""): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    const full = join(root, path);
    return entry.isDirectory() ? snapshot(root, path) : [`${path}:${statSync(full).ino}:${lstatSync(full).isSymbolicLink()}:${readFileSync(full, "utf8")}`];
  });

/** Every file path under a folder, links to files included, not followed into linked folders. */
const filesUnder = (root: string, dir = ""): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    return entry.isDirectory() ? filesUnder(root, path) : [path];
  });

/** A link, or null where this machine can't make one (Windows without Developer Mode). */
const linked = (target: string, at: string, kind: "dir" | "file") => {
  try {
    symlinkSync(target, at, kind === "dir" ? "junction" : "file");
    return at;
  } catch {
    return null;
  }
};

describeFeature(feature, ({ Background, Rule, AfterEachScenario }) => {
  let scratch: string;
  let course: string;
  let own: string;
  let ownBefore: string[];
  let made: string;
  let lines: string[];
  let skipped: boolean;
  let added: string[];

  const authoringAt = (root: string) =>
    createAuthoring({ fs: new NodeFileSystem(root), rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => `plan-${Math.random()}` });
  const ownFile = (name: string) => ({ path: name.slice(name.lastIndexOf("/") + 1), bytes: new Uint8Array(readFileSync(join(own, name))) });
  const say = (line: string) => lines.push(line);

  AfterEachScenario(() => rmSync(scratch, { recursive: true, force: true }));

  Background(({ Given, And }) => {
    Given("a course on disk with a week and a lecture", () => {
      scratch = mkdtempSync(join(tmpdir(), "studio-copying-"));
      course = join(scratch, "course");
      own = join(scratch, "my-material");
      lines = [];
      skipped = false;
      added = [];
      write(course, {
        "course.md": "# Web Development\n",
        "properties.yaml": "credits: Leigh\n",
        "netlify.toml": '[build]\n  publish = "json"\n',
        "topic-01/topic.md": "# Week 1\n",
        "topic-01/talk-01-html/talk.md": "# HTML\n",
      });
    });
    And("the lecturer's own folder holding {string}, {string} and {string}", (_: unknown, ...names: string[]) => {
      write(own, Object.fromEntries(names.map((name) => [name, `${name} as the lecturer made it`])));
      write(own, { "notes.md": "# My notes\n" });
      ownBefore = snapshot(own);
    });
  });

  const uploads = async (_: unknown, name: string, item: string) => {
    const authoring = authoringAt(course);
    const before = new Set(filesUnder(course));
    const planned = await authoring.planUpload(item, [ownFile(name)]);
    expect(planned.ok, planned.ok ? "" : planned.message).toBe(true);
    if (planned.ok) expect(await authoring.apply(planned.plan)).toEqual({ ok: true });
    added = filesUnder(course).filter((path) => !before.has(path));
  };
  const pictures = async (_: unknown, name: string, folder: string) => {
    const before = new Set(filesUnder(course));
    expect(await runPicture(authoringAt(course), folder, ownFile(name), say), lines.join(" / ")).toBe(0);
    added = filesUnder(course).filter((path) => !before.has(path));
  };
  const loads = async (_: unknown, name: string) => {
    let n = 0;
    const code = await runHeadlessLoad(
      new NodeFileSystem(own),
      (parent) => ({ rules: courseRules, newId: () => `plan-${++n}`, makeFolder: nodeCourseFolder(parent) }),
      [scratch, "--name", name],
      say,
    );
    expect(code, lines.join(" / ")).toBe(0);
    made = join(
      scratch,
      readdirSync(scratch).find((entry) => !["course", "my-material"].includes(entry))!,
    );
  };
  /** The course holds a file of its own, not a link, with the original's bytes, at `folder`. */
  const ownCopy = (root: string, original: string, folder: string) => {
    const bytes = readFileSync(join(own, original), "utf8");
    const copies = filesUnder(root)
      .filter((path) => path.startsWith(folder === "" ? "" : `${folder}/`) && !path.startsWith(BIN_FOLDER))
      .filter((path) => readFileSync(join(root, path), "utf8") === bytes);
    expect(copies, `no copy of ${original} under ${folder}`).not.toEqual([]);
    for (const path of copies) {
      expect(lstatSync(join(root, path)).isSymbolicLink()).toBe(false);
      expect(statSync(join(root, path)).ino).not.toBe(statSync(join(own, original)).ino);
    }
  };
  const unchanged = () => expect(snapshot(own)).toEqual(ownBefore);
  const arranges = async (_: unknown, words: string) => {
    lines = [];
    await runHeadless(authoringAt(course), "arrange", say, words);
  };
  const removeAll = async (root: string, paths: string[]) => {
    for (const path of paths) {
      lines = [];
      expect(await runHeadless(authoringAt(root), "arrange", say, `remove ${path}`), lines.join(" / ")).toBe(0);
    }
  };
  const binHolds = (_: unknown, name: string) => expect(filesUnder(join(course, BIN_FOLDER)).map((path) => path.slice(path.lastIndexOf("/") + 1))).toContain(name);

  Rule(
    "The Studio shall add a file from the lecturer's computer, a library or a folder of material by writing a copy of it into the course folder, leaving the original where it was, unchanged.",
    ({ RuleScenario }) => {
      RuleScenario("Slides uploaded to a lecture", ({ When, Then, And }) => {
        When("the lecturer uploads {string} from their folder to {string}", uploads);
        Then("the course shall hold its own copy of {string} in {string}", (_, name: string, folder: string) => ownCopy(course, name, folder));
        And("the lecturer's own folder shall be unchanged", unchanged);
      });

      RuleScenario("A card picture", ({ When, Then, And }) => {
        When("the lecturer makes {string} from their folder the picture for {string}", pictures);
        Then("the course shall hold its own copy of {string} in {string}", (_, name: string, folder: string) => ownCopy(course, name, folder));
        And("the lecturer's own folder shall be unchanged", unchanged);
      });

      RuleScenario("A folder of material made into a course", ({ When, Then, And }) => {
        When("the lecturer loads their folder as a new course {string}", loads);
        Then("the new course shall hold its own copy of {string}", (_, name: string) => ownCopy(made, name, ""));
        And("the lecturer's own folder shall be unchanged", unchanged);
      });
    },
  );

  Rule("When a lecturer removes something Studio added, the Studio shall move only the course's copy to the bin and leave the original unchanged.", ({ RuleScenario }) => {
    RuleScenario("Uploaded slides removed", ({ When, And, Then }) => {
      When("the lecturer uploads {string} from their folder to {string}", uploads);
      And("the lecturer removes the uploaded {string} from {string}", async (_, name: string, folder: string) => {
        const pdfs = added.filter((path) => path.startsWith(`${folder}/`) && path.endsWith(".pdf"));
        expect(pdfs, `${name} wasn't added`).toHaveLength(1);
        await removeAll(course, pdfs);
      });
      Then("the course's bin shall hold {string}", (_, name: string) => {
        const binned = filesUnder(join(course, BIN_FOLDER));
        expect(
          binned.some((path) => readFileSync(join(course, BIN_FOLDER, path), "utf8") === readFileSync(join(own, name), "utf8")),
          binned.join(", "),
        ).toBe(true);
      });
      And("the lecturer's own folder shall be unchanged", unchanged);
    });

    RuleScenario("A week dragged from My files removed", ({ When, And, Then }) => {
      When("the lecturer drags {string} from My files onto {string}", async (_, name: string, week: string) => {
        const myFiles = createMyFiles(memoryOwnFiles({ [own]: new NodeFileSystem(own) }));
        await myFiles.open(own);
        const entry = (await myFiles.listing("")).find((found) => found.name === name)!;
        const authoring = authoringAt(course);
        const before = new Set(readdirSync(join(course, week)));
        const proposal = await authoring.planMaterial(week, await myFiles.dropped(entry));
        expect(proposal.plan, proposal.tray.map((file) => file.message).join(" / ")).not.toBeNull();
        expect(await authoring.apply(proposal.plan!)).toEqual({ ok: true });
        added = readdirSync(join(course, week))
          .filter((entry) => !before.has(entry))
          .map((entry) => `${week}/${entry}`);
        expect(added).not.toEqual([]);
        ownCopy(course, "week-1/talk-1-intro.pdf", week);
      });
      And("the lecturer removes what the drag added", () => removeAll(course, added));
      Then("the lecturer's own folder shall be unchanged", unchanged);
    });

    RuleScenario("A card picture taken off", ({ When, And, Then }) => {
      When("the lecturer makes {string} from their folder the picture for {string}", pictures);
      And("the lecturer asks for the usual icon on {string}", async (_, folder: string) => {
        lines = [];
        expect(await runHeadless(authoringAt(course), "picture-off", say, folder), lines.join(" / ")).toBe(0);
      });
      Then("the course's bin shall hold {string}", binHolds);
      And("the lecturer's own folder shall be unchanged", unchanged);
    });

    RuleScenario("A week of a course made from material removed", ({ When, And, Then }) => {
      When("the lecturer loads their folder as a new course {string}", loads);
      And("the lecturer removes the first week of the new course", async () => {
        const bytes = readFileSync(join(own, "week-1/talk-1-intro.pdf"), "utf8");
        const copy = filesUnder(made).find((path) => readFileSync(join(made, path), "utf8") === bytes)!;
        await removeAll(made, [copy.slice(0, copy.indexOf("/"))]);
        expect(
          filesUnder(made)
            .filter((path) => !path.startsWith(BIN_FOLDER))
            .some((path) => readFileSync(join(made, path), "utf8") === bytes),
        ).toBe(false);
      });
      Then("the lecturer's own folder shall be unchanged", unchanged);
    });
  });

  Rule(
    "If a change would write, move or remove a file inside a folder that is a link to somewhere else, then the Studio shall refuse it, change nothing and name the linked folder.",
    ({ RuleScenario }) => {
      const linksFolder = (_: unknown, folder: string) => {
        skipped = linked(own, join(course, folder), "dir") === null;
      };
      RuleScenario("A file inside a linked folder isn't removed", ({ Given, When, Then, And }) => {
        Given("the course's {string} is a link to the lecturer's own folder", linksFolder);
        When("the lecturer arranges {string}", async (_, words: string) => {
          if (!skipped) await arranges(_, words);
        });
        Then("the command shall say {string}", (_, words: string) => {
          if (!skipped) expect(lines.join(" / ")).toContain(words);
        });
        And("the lecturer's own folder shall be unchanged", unchanged);
      });

      RuleScenario("The linked folder itself goes to the bin as a link", ({ Given, When, Then, And }) => {
        Given("the course's {string} is a link to the lecturer's own folder", linksFolder);
        When("the lecturer arranges {string}", async (_, words: string) => {
          if (!skipped) await arranges(_, words);
        });
        Then("the course shall have no {string}", (_, path: string) => {
          if (!skipped) expect(readdirSync(course)).not.toContain(path);
        });
        And("the lecturer's own folder shall be unchanged", unchanged);
      });
    },
  );

  Rule(
    "When the Studio writes a file in the course where a link to another file stands, the Studio shall replace the link with its own file and leave the file the link pointed at unchanged.",
    ({ RuleScenario }) => {
      RuleScenario("The course page is a link to the lecturer's own file", ({ Given, When, Then, And }) => {
        Given("the course's {string} is a link to {string} in the lecturer's own folder", (_, path: string, name: string) => {
          rmSync(join(course, path));
          skipped = linked(join(own, name), join(course, path), "file") === null;
        });
        When("the lecturer sets the details {string}", async (_, details: string) => {
          if (skipped) return;
          lines = [];
          expect(await runHeadless(authoringAt(course), "details", say, details), lines.join(" / ")).toBe(0);
        });
        Then("the course's {string} shall be a file of its own that names {string}", (_, path: string, words: string) => {
          if (skipped) return;
          expect(lstatSync(join(course, path)).isSymbolicLink()).toBe(false);
          expect(readFileSync(join(course, path), "utf8")).toContain(words);
        });
        And("the lecturer's own folder shall be unchanged", unchanged);
      });
    },
  );
});
