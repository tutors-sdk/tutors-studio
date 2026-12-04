import { readFileSync } from "node:fs";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import type { ArrangePlan, AuthoringPort, ItemPlan } from "../../src/application/ports/authoring.ts";
import { flatten } from "../../src/domain/course-map.ts";
import { plainKind } from "../../src/domain/plain-names.ts";
import { copiedName } from "../../src/domain/compose.ts";
import { templateById, templateFiles } from "../../src/domain/templates.ts";
import type { Finding } from "../../src/domain/finding.ts";

const feature = await loadFeature("spec/features/plain-names.feature");

describeFeature(feature, ({ Rule }) => {
  let fs: MemoryFileSystem;
  let authoring: AuthoringPort;
  let proposal: ItemPlan;
  let before: Record<string, string>;

  const weekOne = () => {
    fs = new MemoryFileSystem({
      "course.md": "# Web Development\n",
      "netlify.toml": '[build]\n  publish = "json"\n',
      "topic-01/topic.md": "# Week 1\n",
      "topic-01/lab-01/01.Setup.md": "# Setup\n\nInstall the tools.\n",
    });
    before = fs.snapshot();
    authoring = createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => "plan-1" });
  };
  const add = async (word: string, title: string, folder: string, address?: string) => {
    proposal = await authoring.planItem(folder, word, title, address);
  };
  const makes = (_: unknown, folder: string, file: string) => {
    expect(proposal).toMatchObject({ ok: true, folder });
    if (!proposal.ok) return;
    expect(proposal.plan.ops.map((op) => (op.op === "move" ? op.to : op.path))).toContain(`${folder}/${file}`);
  };
  const accept = async () => {
    if (!proposal.ok) throw new Error(proposal.message);
    expect(await authoring.apply(proposal.plan)).toEqual({ ok: true });
  };
  const noErrors = async () => expect((await authoring.refresh()).findings.filter((f) => f.severity === "error")).toEqual([]);
  const shows = async (_: unknown, path: string, label: string, title: string) => {
    const node = flatten((await authoring.refresh()).map).find((n) => n.path === path)!;
    expect({ label: node.label, title: node.title, unpublished: node.unpublished }).toEqual({ label, title, unpublished: false });
  };
  const ownFolders = () => {
    fs = new MemoryFileSystem({
      "course.md": "# Web Development\n",
      "netlify.toml": '[build]\n  publish = "json"\n',
      "topic-01/topic.md": "# Week 1\n",
      "topic-01/lab-01/01.Setup.md": "# Setup\n\nInstall the tools.\n",
      "topic-01/Intro slides/intro.pdf": "%PDF-1.4\n",
      "topic-01/Grid practical/setup.md": "# Setup\n\nOpen the starter.\n",
      "topic-01/Grid practical/the grid.md": "# The grid\n\nTwo columns.\n",
      "Week 2/overview.md": "# Week 2\n\nLayout.\n",
      "Week 3/topic.md": "# Week 3: Grid\n",
      "Week 3/talk-01/talk.md": "# Grid\n",
      "Week 3/talk-01/slides.pdf": "%PDF",
    });
    before = fs.snapshot();
    authoring = createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => "plan-1" });
  };
  const make = async (folder: string, word: string) => {
    proposal = await authoring.planVisible(folder, word);
  };
  const opsOf = () => (proposal.ok ? proposal.plan.ops : []);
  const moves = (_: unknown, from: string, to: string) => {
    expect(proposal.ok).toBe(true);
    expect(opsOf()).toContainEqual({ op: "move", from, to });
  };
  const writes = (_: unknown, path: string) =>
    expect(
      opsOf()
        .filter((op) => op.op === "write")
        .map((op) => (op.op === "write" ? op.path : "")),
    ).toContain(path);
  const says = (_: unknown, words: string) => {
    expect(proposal.ok).toBe(false);
    if (!proposal.ok) expect(proposal.message).toContain(words);
  };

  Rule(
    "The Studio shall offer what a lecturer can add by the lecturer's own words, and map each word to the kind Tutors reads from a folder's name.",
    ({ RuleScenarioOutline }) => {
      RuleScenarioOutline("The words a lecturer uses", ({ Given, Then }, variables) => {
        Given("the words Studio offers", () => {});
        Then('"<word>" shall make a "<kind>"', () => expect(plainKind(variables.word)?.kind).toBe(variables.kind));
      });
    },
  );

  Rule(
    "When a lecturer adds a lecture, lab, reading, link or code repository to a week by its plain name and a title, the Studio shall propose a plan that makes the folder Tutors reads and its first files.",
    ({ RuleScenario }) => {
      RuleScenario("A lab and a lecture added to Week 1", ({ Given, When, Then, And }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to {string}", (_, word: string, title: string, folder: string) => add(word, title, folder));
        Then("the plan shall make {string} with {string}", makes);
        And("nothing shall have been written to the course", () => expect(fs.snapshot()).toEqual(before));
        When("the lecturer accepts the plan", accept);
        Then("{string} shall show as a {string} titled {string}", shows);
      });
      RuleScenario("A lecture added to Week 1", ({ Given, When, Then }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to {string}", (_, word: string, title: string, folder: string) => add(word, title, folder));
        Then("the plan shall make {string} with {string}", makes);
        When("the lecturer accepts the plan", accept);
        Then("the course shall have no errors", noErrors);
      });
      RuleScenario("A link with its address", ({ Given, When, Then }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} at {string} to {string}", (_, word: string, title: string, address: string, folder: string) =>
          add(word, title, folder, address),
        );
        Then("the plan shall make {string} with {string}", makes);
        When("the lecturer accepts the plan", accept);
        Then("the course shall have no errors", noErrors);
      });
    },
  );

  Rule(
    "When a lecturer adds a week to the course or to a unit, the Studio shall propose a plan that makes the next numbered topic titled as the lecturer typed it.",
    ({ RuleScenario }) => {
      RuleScenario("Week 2 added to the course", ({ Given, When, Then }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to the course", (_, word: string, title: string) => add(word, title, ""));
        Then("the plan shall make {string} with {string}", makes);
        When("the lecturer accepts the plan", accept);
        Then("{string} shall show as a {string} titled {string}", shows);
      });
    },
  );

  Rule("If the lecturer's word, title, address or place can't make an item, then the Studio shall say what to change and propose no plan.", ({ RuleScenario }) => {
    RuleScenario("Answers Studio can't use", ({ Given, When, Then, And }) => {
      Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
      When("the lecturer adds a {string} called {string} to {string}", (_, word: string, title: string, folder: string) => add(word, title, folder));
      Then("Studio shall say {string}", says);
      When("the lecturer then adds a {string} called {string} to {string}", (_, word: string, title: string, folder: string) => add(word, title, folder));
      Then("Studio shall also say {string}", says);
      When("the lecturer adds a {string} called {string} at {string} to {string}", (_, word: string, title: string, address: string, folder: string) =>
        add(word, title, folder, address),
      );
      Then("Studio shall still say {string}", says);
      When("the lecturer adds a {string} called {string} to the course", (_, word: string, title: string) => add(word, title, ""));
      Then("Studio shall say at last {string}", says);
      And("nothing shall have been written to the course", () => expect(fs.snapshot()).toEqual(before));
    });
  });

  Rule(
    "When a lecturer makes a folder students can't see into a lecture, lab, reading or week by its plain name, the Studio shall propose a plan that renames the folder to the kind Tutors reads, keeps everything inside it, and adds only the files that kind still needs.",
    ({ RuleScenario }) => {
      RuleScenario("A folder of slides made into a lecture", ({ Given, When, Then, And }) => {
        Given(`a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"`, ownFolders);
        When("the lecturer makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
        Then("the plan shall move {string} to {string}", moves);
        And("the plan shall write {string}", writes);
        And("the plan shall write nothing else", () => expect(opsOf().filter((op) => op.op === "write")).toHaveLength(1));
        And("nothing shall have been written to the course", () => expect(fs.snapshot()).toEqual(before));
        When("the lecturer accepts the plan", accept);
        Then("{string} shall show as a {string} titled {string}", shows);
        And("{string} shall still be there", async (_, path: string) => expect(await fs.exists(path)).toBe(true));
      });
      RuleScenario("A loose folder made into a week", ({ Given, When, Then }) => {
        Given(`a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"`, ownFolders);
        When("the lecturer makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
        Then("the plan shall move {string} to {string}", moves);
        When("the lecturer accepts the plan", accept);
        Then("{string} shall show as a {string} titled {string}", shows);
      });
    },
  );

  Rule(
    "When a lecturer makes a folder of pages into a lab, the Studio shall propose numbering its unnumbered pages as steps, in name order, after any steps it already has.",
    ({ RuleScenario }) => {
      RuleScenario("A practical's pages become steps", ({ Given, When, Then, And }) => {
        Given(`a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"`, ownFolders);
        When("the lecturer makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
        Then("the plan shall move {string} to {string}", moves);
        And("the plan shall also move {string} to {string}", moves);
        When("the lecturer accepts the plan", accept);
        Then("{string} shall show as a {string} titled {string}", shows);
        And("{string} shall have no errors", async (_, path: string) =>
          expect((await authoring.refresh()).findings.filter((f) => f.severity === "error" && (f.path === path || f.path.startsWith(`${path}/`)))).toEqual([]),
        );
      });
    },
  );

  Rule("If the lecturer's word can't make the folder something students see where it sits, then the Studio shall say which words can and propose no plan.", ({ RuleScenario }) => {
    RuleScenario("Words that don't fit the folder", ({ Given, When, Then, And }) => {
      Given(`a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"`, ownFolders);
      When("the lecturer makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
      Then("Studio shall say {string}", says);
      When("the lecturer then makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
      Then("Studio shall also say {string}", says);
      When("the lecturer finally makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
      Then("Studio shall still say {string}", says);
      And("nothing shall have been written to the course", () => expect(fs.snapshot()).toEqual(before));
    });
  });

  Rule(
    "While a folder Tutors leaves out has a name that declares no kind, the Studio shall leave the lecturer to choose what it is, and offer no rename that picks the kind for them, alone or among the safe fixes.",
    ({ RuleScenario }) => {
      RuleScenario("Week 3 waits for the lecturer to say what it is", ({ Given, When, Then, And }) => {
        let found: Finding;
        Given(`a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"`, ownFolders);
        When("the lecturer looks at what Studio would fix in {string}", async (_, folder: string) => {
          found = (await authoring.refresh()).findings.find((f) => f.path === folder && f.rule === "V002")!;
          expect(found).toBeDefined();
        });
        Then("Studio shall offer no rename for {string}", () => {
          expect(found.suggestedName).toBeUndefined();
          expect(found.fix).toBeUndefined();
          expect(authoring.planFix(found)).toBeNull();
        });
        And("the safe fixes shall leave {string} where it is", async (_, folder: string) => {
          const all = await authoring.planFixAll();
          expect((all?.ops ?? []).filter((op) => op.op === "move" && op.from === folder)).toEqual([]);
        });
        When("the lecturer makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
        Then("the plan shall move {string} to {string}", moves);
      });
    },
  );

  Rule("The Studio shall offer a video link to add to a week and a section to add at the top of the course, by those names.", ({ RuleScenario }) => {
    RuleScenario("A video link added to Week 1", ({ Given, When, Then, And }) => {
      Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
      When("the lecturer adds a {string} called {string} at {string} to {string}", (_, word: string, title: string, address: string, folder: string) =>
        add(word, title, folder, address),
      );
      Then("the plan shall make {string} with {string}", makes);
      And("the video's id shall be {string}", (_, id: string) => {
        const op = opsOf().find((candidate) => candidate.op === "write" && candidate.path.endsWith("/videoid"));
        expect(op?.op === "write" ? new TextDecoder().decode(op.content) : "").toBe(`${id}\n`);
      });
      When("the lecturer accepts the plan", accept);
      Then("the course shall have no errors", noErrors);
    });
    RuleScenario("A section added to the course", ({ Given, When, Then }) => {
      Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
      When("the lecturer adds a {string} called {string} to the course", (_, word: string, title: string) => add(word, title, ""));
      Then("the plan shall make {string} with {string}", makes);
      When("the lecturer accepts the plan", accept);
      Then("{string} shall show as a {string} titled {string}", shows);
    });
    RuleScenario("A section inside a week", ({ Given, When, Then }) => {
      Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
      When("the lecturer adds a {string} called {string} to {string}", (_, word: string, title: string, folder: string) => add(word, title, folder));
      Then("Studio shall say {string}", says);
    });
  });

  Rule(
    "When a lecturer adds a lecture written as slides, the Studio shall propose a plan that starts it with a Marp deck whose first slide is the lecture's title and whose next slides, split by --- lines, are there to write over.",
    ({ RuleScenario }) => {
      RuleScenario("A lecture on flexbox, written as slides", ({ Given, When, Then, And }) => {
        const deck = () => {
          const op = opsOf().find((each) => each.op === "write" && each.path.endsWith("slides.marp"));
          return op?.op === "write" ? new TextDecoder().decode(op.content) : "";
        };
        const slides = () =>
          deck()
            .replace(/^---\n[\s\S]*?\n---\n/, "")
            .split(/\n---\n/)
            .map((slide) => slide.trim());
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to {string}", (_, word: string, title: string, folder: string) => add(word, title, folder));
        Then("the plan shall make {string} with {string}", makes);
        And("the deck shall start with Marp's settings", () => expect(deck()).toMatch(/^---\nmarp: true\n[\s\S]*?\n---\n/));
        And("its first slide shall read {string}", (_, heading: string) => expect(slides()[0]).toBe(heading));
        And("it shall have {int} slides", (_, count: number) => expect(slides()).toHaveLength(count));
        When("the lecturer accepts the plan", accept);
        Then("the course shall have no errors", noErrors);
      });
    },
  );

  Rule(
    "Where the Studio names a lab's folder, whether a new lab, a lab in a template or example, or a lab it copies into a course, the Studio shall start the name with book-, Tutors' own name for a lab's folder, so the reader opens the lab from its card.",
    ({ RuleScenario }) => {
      RuleScenario("Labs Studio names", ({ Given, When, Then, And }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to {string}", (_, word: string, title: string, folder: string) => add(word, title, folder));
        Then("the plan shall make {string} with {string}", makes);
        And("a template's week 2 lab shall be named {string}", (_, name: string) => {
          const template = templateById("lecture-lab")!;
          const paths = templateFiles(template, 2, "").map((file) => file.path);
          expect(paths.some((path) => path.split("/").includes(name))).toBe(true);
          expect(paths.some((path) => /(^|\/)lab-/.test(path))).toBe(false);
        });
        And("a copy of {string} into a week holding {string} shall be named {string}", (_, original: string, there: string, name: string) =>
          expect(copiedName("lab", original, [there])).toBe(name),
        );
      });
    },
  );

  Rule(
    "While a course has a lab in a lab-… folder, the Studio shall offer on Check one plan that renames each such folder to book-…, keeping the rest of its name, and write nothing until the lecturer accepts it.",
    ({ RuleScenario }) => {
      let renames: ArrangePlan;
      const labs = (_: unknown, first: string, second: string, third: string) => {
        const lab = (path: string) => ({ [`${path}/01.${path.endsWith("arrays") ? "Arrays" : "Setup"}.md`]: `# ${path.endsWith("arrays") ? "Arrays" : "Setup"}\n\nStart here.\n` });
        fs = new MemoryFileSystem({
          "course.md": "# Web Development\n",
          "netlify.toml": '[build]\n  publish = "json"\n',
          "topic-01/topic.md": "# Week 1\n",
          "topic-02/topic.md": "# Week 2\n",
          ...lab(first),
          ...lab(second),
          ...lab(third),
        });
        before = fs.snapshot();
        authoring = createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => "plan-1" });
      };
      const ask = async () => {
        renames = await authoring.planLabNames();
      };
      const renamed = (_: unknown, from: string, to: string) => {
        expect(renames.ok).toBe(true);
        expect(renames.ok ? renames.plan.ops : []).toContainEqual({ op: "move", from, to });
      };
      RuleScenario("A course made before Studio named labs book-…", ({ Given, When, Then, And }) => {
        Given("a course with labs {string} and {string} beside {string}", labs);
        When("the lecturer asks Studio to rename its labs", ask);
        Then("the plan shall rename {string} to {string}", renamed);
        And("the plan shall rename {string} to {string}", renamed);
        And("nothing shall have changed yet", () => expect(fs.snapshot()).toEqual(before));
        When("the lecturer accepts the renames", async () => {
          if (!renames.ok) throw new Error(renames.message);
          expect(await authoring.apply(renames.plan)).toEqual({ ok: true });
        });
        Then("{string} shall show as a {string} titled {string}", shows);
        And("the course shall have no errors", noErrors);
      });
      RuleScenario("A course whose labs are all book-…", ({ Given, When, Then }) => {
        Given("a course with labs {string} and {string} beside {string}", labs);
        When("the lecturer asks Studio to rename its labs", ask);
        Then("Studio shall offer no plan, saying {string}", (_, words: string) => expect(renames).toEqual({ ok: false, message: words }));
      });
    },
  );

  Rule(
    "While a course with labs in lab-… folders is open, the Studio shall offer the same rename in Settings, listing each folder it renames before the lecturer accepts it.",
    ({ RuleScenario }) => {
      let app = "";
      let section = "";
      const read = () => {
        app = readFileSync("src/ui/App.svelte", "utf8");
        section = readFileSync("src/ui/components/LabNamesSection.svelte", "utf8");
      };
      RuleScenario("Settings with such a course open", ({ Given, Then, And }) => {
        Given("how Settings is shown with a course open", read);
        Then("Settings shall be given the open course's lab rename plan and the way to accept it", () =>
          expect(app).toMatch(
            /labNames=\{course && session \? \{ name: [^}]*plan: \(\) => course!\.authoring\.planLabNames\(\), accept: session\.apply\.bind\(session\) \} : undefined\}/,
          ),
        );
        And("the rename section shall list each folder it renames and its new name, then offer the rename", () => {
          expect(section).toContain("{#each found.ops as op");
          expect(section).toContain("`${op.from} becomes ${op.to}`");
          expect(section).toContain("labNameWords.action(found.ops.length)");
        });
      });
      RuleScenario("Settings with no course open", ({ Given, Then }) => {
        Given("how Settings is shown with a course open", read);
        Then("with no course open Settings shall be given no lab rename", () => expect(app).toMatch(/labNames=\{course && session \?[^\n]*: undefined\}/));
      });
    },
  );

  const groups = () => {
    fs = new MemoryFileSystem({
      "course.md": "# Web Development\n",
      "netlify.toml": '[build]\n  publish = "json"\n',
      "topic-01/topic.md": "# Week 1\n",
      "topic-01/unit-01/unit.md": "# Unit One\n",
      "topic-01/side-01/side.md": "# Extras\n",
    });
    before = fs.snapshot();
    authoring = createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => "plan-1" });
  };
  const addTo = (_: unknown, word: string, title: string, folder: string) => add(word, title, folder);
  const makesNext = (_: unknown, folder: string, file: string) => makes(_, folder, file);

  Rule(
    "When a lecturer adds a group to a week by its plain name and a title, the Studio shall propose a plan that makes the next numbered unit folder in the week, with a unit.md titled as the lecturer typed it.",
    ({ RuleScenario }) => {
      RuleScenario("Two groups in Week 1, as tutors-starter's topics have", ({ Given, When, Then, And }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to {string}", addTo);
        Then("the plan shall make {string} with {string}", makes);
        And("nothing shall have been written to the course", () => expect(fs.snapshot()).toEqual(before));
        When("the lecturer accepts the plan", accept);
        Then("{string} shall show as a {string} titled {string}", shows);
        When("the lecturer then adds a {string} called {string} to {string}", addTo);
        Then("the plan shall make {string} next, with {string}", makesNext);
      });
    },
  );

  Rule(
    "When a lecturer adds a side panel to a week by its plain name and a title, the Studio shall propose a plan that makes the next numbered side folder in the week, with a side.md titled as the lecturer typed it.",
    ({ RuleScenario }) => {
      RuleScenario("A side panel beside Week 1", ({ Given, When, Then }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to {string}", addTo);
        Then("the plan shall make {string} with {string}", makes);
        When("the lecturer accepts the plan", accept);
        Then("{string} shall show as a {string} titled {string}", shows);
      });
    },
  );

  Rule(
    "Where a lecturer leaves a side panel's title empty, the Studio shall make the side panel with an empty side.md, so Tutors shows it with no heading, as tutors-starter's side unit.",
    ({ RuleScenario }) => {
      RuleScenario("The tutors-starter's untitled side unit", ({ Given, When, Then, And }) => {
        Given('a course whose topic-01 is titled "Week 1" and already holds lab-01', weekOne);
        When("the lecturer adds a {string} called {string} to {string}", addTo);
        Then("the plan shall make {string} with {string}", makes);
        When("the lecturer accepts the plan", accept);
        Then("{string} shall be empty", (_, path: string) => expect(fs.snapshot()[path]).toBe(""));
        And("the course shall have no errors", noErrors);
      });
    },
  );

  Rule(
    "While a group or side panel sits in a week, the Studio shall offer to add lectures, labs, readings, links, code repositories and video links to it, as to the week, and make a folder in it that students can't see into one of those.",
    ({ RuleScenario }) => {
      RuleScenario("A lecture and a lab in a group, and a reading in a side panel", ({ Given, When, Then, And }) => {
        Given('a course whose Week 1 has a group "Unit One" and a side panel "Extras"', groups);
        When("the lecturer adds a {string} called {string} to {string}", addTo);
        Then("the plan shall make {string} with {string}", makes);
        When("the lecturer accepts the plan", accept);
        And("the lecturer then adds a {string} called {string} to {string}", addTo);
        Then("the plan shall make {string} next, with {string}", makesNext);
        When("the lecturer accepts that plan too", accept);
        And("the lecturer adds a {string} called {string} to {string} at last", addTo);
        Then("the plan shall make {string} last, with {string}", makesNext);
        When("the lecturer accepts the last plan", accept);
        Then("the course shall have no errors", noErrors);
        And("{string} shall show as a {string} titled {string}", shows);
      });
      RuleScenario("A loose folder in a group made into a lab", ({ Given, When, Then, And }) => {
        Given('a course whose Week 1 has a group "Unit One" and a side panel "Extras"', groups);
        And("the lecturer's own folder {string} in the group", async (_, folder: string) => {
          await fs.write(`${folder}/steps.md`, new TextEncoder().encode("# Steps\n"));
        });
        When("the lecturer makes {string} a {string}", (_, folder: string, word: string) => make(folder, word));
        Then("the plan shall move {string} to {string}", moves);
      });
      RuleScenario("The add form in a group offers what a week holds, but no group inside it", ({ Given, Then, And }) => {
        let detail = "";
        let form = "";
        Given("how a group's add form chooses its words", () => {
          detail = readFileSync("src/ui/components/NodeDetail.svelte", "utf8");
          form = readFileSync("src/ui/components/AddItem.svelte", "utf8");
        });
        Then("a group in a week shall add with the group scope", () => {
          expect(detail).toContain('const inWeek = $derived((node.kind === "unit" || node.kind === "side") && parent?.kind === "topic");');
          expect(detail).toMatch(/inWeek \? "group"/);
        });
        And("the group scope shall offer the week's words but not {string} or {string}", (_, group: string, side: string) => {
          expect(form).toContain('scope === "group" ? plain.goesIn === "week" && !plain.holds');
          expect([plainKind(group)?.holds, plainKind(side)?.holds]).toEqual([true, true]);
        });
      });
    },
  );

  Rule(
    "If the lecturer adds a group or side panel inside a group, a side panel or anywhere but a week, then the Studio shall say it goes straight in a topic and propose no plan.",
    ({ RuleScenario }) => {
      RuleScenario("Groups only go straight in a week", ({ Given, When, Then, And }) => {
        Given('a course whose Week 1 has a group "Unit One" and a side panel "Extras"', groups);
        When("the lecturer adds a {string} called {string} to {string}", addTo);
        Then("Studio shall say {string}", says);
        When("the lecturer then adds a {string} called {string} to {string}", addTo);
        Then("Studio shall also say {string}", says);
        When("the lecturer adds a {string} called {string} to the course", (_, word: string, title: string) => add(word, title, ""));
        Then("Studio shall say at last {string}", says);
        And("nothing shall have been written to the course", () => expect(fs.snapshot()).toEqual(before));
      });
    },
  );

  Rule(
    "When a lecturer drops material on a group or side panel in a topic, the Studio shall show a plan that puts each item it makes in that group or side panel, as it does for a topic.",
    ({ RuleScenario }) => {
      RuleScenario("A zip and slides dropped on a group", ({ Given, When, Then, And }) => {
        let dropped: Awaited<ReturnType<AuthoringPort["planMaterial"]>>;
        const puts = (_: unknown, path: string) => expect(dropped.plan?.ops.map((op) => (op.op === "write" ? op.path : ""))).toContain(path);
        Given('a course whose Week 1 has a group "Unit One" and a side panel "Extras"', groups);
        When("the lecturer drops {string} and {string} on {string}", async (_, a: string, b: string, folder: string) => {
          dropped = await authoring.planMaterial(folder, [
            { path: a, bytes: new Uint8Array([80, 75, 3, 4]) },
            { path: b, bytes: new TextEncoder().encode("%PDF-1.7") },
          ]);
        });
        Then("the plan shall put {string} in the group", puts);
        And("the plan shall put {string} in the group too", puts);
        When("the lecturer accepts the dropped material", async () => expect(await authoring.apply(dropped.plan!)).toEqual({ ok: true }));
        Then("the course shall have no errors", noErrors);
        And("{string} shall show as a {string} titled {string}", shows);
      });
    },
  );
});
