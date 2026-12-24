import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { runHeadless } from "../../src/adapters/cli/headless/headless.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import { platformLimits } from "../../src/adapters/tutor/platform/platform-limits.ts";
import type { AuthoringPort } from "../../src/application/ports/authoring.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import type { TutorPolicy } from "../../src/domain/tutor-limits.ts";

const feature = await loadFeature("spec/features/tutor-limits.feature");

describeFeature(feature, ({ Background, Rule }) => {
  let fs: MemoryFileSystem;
  let authoring: AuthoringPort;
  let before: Record<string, string>;
  let lines: string[];
  let plans = 0;

  const run = async (command: string, target = "") => {
    lines = [];
    await runHeadless(authoring, command, (line) => lines.push(line), target);
  };
  const policy = (): TutorPolicy => {
    const read = platformLimits.read(fs.snapshot()["ai.yaml"] ?? "");
    if (!read.ok) throw new Error(read.problem);
    return read.policy;
  };
  const accept = async (planned: Awaited<ReturnType<AuthoringPort["planArrange"]>>) => {
    if (!planned.ok) throw new Error(planned.message);
    expect(await authoring.apply(planned.plan)).toEqual({ ok: true });
  };
  const topicCalled = (title: string) =>
    Object.entries(fs.snapshot())
      .find(([path, text]) => path.endsWith("/topic.md") && text.startsWith(`# ${title}\n`))![0]
      .replace("/topic.md", "");

  Background(({ Given }) => {
    Given("a course with {string}, which has the lab {string} with a step of answers, and {string}", (_, first: string, lab: string, second: string) => {
      fs = new MemoryFileSystem({
        "course.md": "# Web Development\n\nWelcome.\n",
        "netlify.toml": '[build]\n  publish = "json"\n',
        "topic-01/topic.md": `# ${first}\n`,
        [`${lab}/01.Loops.md`]: "# Loops\n\nWrite a loop.\n",
        [`${lab}/02.Answers.md`]: "# Answers\n\nHere is the loop.\n",
        "topic-02/topic.md": `# ${second}\n`,
        "topic-02/talk-01/talk.md": "# Forms\n",
        "topic-02/talk-01/talk.pdf": "%PDF",
      });
      before = fs.snapshot();
      authoring = createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => `plan-${++plans}`, tutorLimits: platformLimits });
    });
  });

  const prints = (_: unknown, line: string) => expect(lines, lines.join("\n")).toContain(line);
  const starts = (_: unknown, start: string) =>
    expect(
      lines.some((line) => line.startsWith(start)),
      lines.join("\n"),
    ).toBe(true);
  const limits = (_: unknown, path: string, words: string) => run("tutor-limit", `${path} ${words}`);

  Rule(
    "When a lecturer chooses a level for the AI tutor, the Studio shall show a plan that writes the level and what happens to an answer to ai.yaml at the course root.",
    ({ RuleScenario }) => {
      RuleScenario("Turning the tutor on", ({ When, Then, And }) => {
        When("the lecturer sets the tutor to {string}", (_, words: string) => run("tutor", words));
        Then("the command prints {string}", prints);
        And("ai.yaml says the level {string} and the hints {string}", (_, level: string, hints: string) => expect(policy()).toEqual({ level, hints, rules: [] }));
      });
      RuleScenario("A level the platform has no policy for", ({ When, Then, And }) => {
        When("the lecturer sets the tutor to {string}", (_, words: string) => run("tutor", words));
        Then("the command prints a line starting {string}", starts);
        And("the course has no ai.yaml", () => expect(fs.snapshot()["ai.yaml"]).toBeUndefined());
      });
    },
  );

  Rule("When a lecturer takes the AI tutor off a course, the Studio shall show a plan that moves ai.yaml to the course's bin.", ({ RuleScenario }) => {
    RuleScenario("Taking it off", ({ Given, When, Then, And }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      When("the lecturer sets the tutor to {string}", (_, words: string) => run("tutor", words));
      Then("the command prints {string}", prints);
      And("the course has no ai.yaml", () => expect(fs.snapshot()["ai.yaml"]).toBeUndefined());
      And("{string} is in the bin", (_, path: string) => expect(Object.keys(fs.snapshot())).toContain(path));
    });
  });

  Rule("When a lecturer narrows the AI tutor at a topic or an item, the Studio shall show a plan that writes one rule for that place to ai.yaml.", ({ RuleScenario }) => {
    RuleScenario("No answers in one topic", ({ Given, When, Then, And }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      When("the lecturer limits the tutor at {string} with {string}", limits);
      Then("the command prints a line starting {string}", starts);
      And("the only rule is for {string} with hints {string}", (_, where: string, hints: string) => expect(policy().rules).toEqual([{ where, hints }]));
    });
    RuleScenario("Taking the limit off again", ({ Given, And, When, Then }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      And("the lecturer limited the tutor at {string} with {string}", limits);
      When("the lecturer limits the tutor at {string} with {string}", limits);
      Then("ai.yaml has no rules", () => expect(policy().rules).toEqual([]));
    });
    RuleScenario("A slip on the command line takes no limit away", ({ Given, And, When, Then }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      And("the lecturer limited the tutor at {string} with {string}", limits);
      When("the lecturer limits the tutor at {string} with {string}", limits);
      Then("the command prints a line starting {string}", starts);
      And("the only rule is for {string} with hints {string}", (_, where: string, hints: string) => expect(policy().rules).toEqual([{ where, hints }]));
    });
    RuleScenario("A course with no tutor", ({ When, Then, And }) => {
      When("the lecturer limits the tutor at {string} with {string}", limits);
      Then("the command prints {string}", prints);
      And("the course has no ai.yaml", () => expect(fs.snapshot()["ai.yaml"]).toBeUndefined());
    });
  });

  Rule(
    "If a lecturer asks for more from the AI tutor at a place than what is above it allows, then the Studio shall write nothing and say that something above already allows less.",
    ({ RuleScenario }) => {
      RuleScenario("Direct answers in a course where the lecturer approves each one", ({ Given, When, Then, And }) => {
        Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
        When("the lecturer limits the tutor at {string} with {string}", limits);
        Then("the command prints {string}", prints);
        And("ai.yaml has no rules", () => expect(policy().rules).toEqual([]));
      });
      RuleScenario("More depth than the level gives", ({ Given, When, Then, And }) => {
        Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
        When("the lecturer limits the tutor at {string} with {string}", limits);
        Then("the command prints {string}", prints);
        And("ai.yaml has no rules", () => expect(policy().rules).toEqual([]));
      });
    },
  );

  Rule("When a change to the AI tutor allows less than a rule further down, the Studio shall take the wider limit out of that rule in the same plan.", ({ RuleScenario }) => {
    RuleScenario("A topic is turned off above a lab with a rule of its own", ({ Given, And, When, Then }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      And("the lecturer limited the tutor at {string} with {string}", limits);
      When("the lecturer limits the tutor at {string} with {string}", limits);
      Then("the rule for {string} keeps the depth {string} and no hints", (_, where: string, depth: string) => expect(policy().rules).toContainEqual({ where, depth }));
      And("at {string} the tutor gives no answers, set at {string}", async (_, path: string, from: string) =>
        expect(await authoring.tutor(path)).toMatchObject({ state: "on", limit: { hints: "off", from: expect.arrayContaining([from]) } }),
      );
    });
  });

  Rule(
    "When a lecturer marks a lab step as holding a solution, the Studio shall show a plan that marks the step in ai.yaml by the name Tutors publishes it under.",
    ({ RuleScenario }) => {
      RuleScenario("The answers are in the second step", ({ Given, When, Then }) => {
        Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
        When("the lecturer limits the tutor at {string} with {string}", limits);
        Then("the only rule marks {string} as a solution", (_, where: string) => expect(policy().rules).toEqual([{ where, solution: true }]));
      });
    },
  );

  Rule(
    "When a lecturer asks what the AI tutor may do at a place, the Studio shall show the limit the AI platform works out there and the rules that set it.",
    ({ RuleScenario }) => {
      RuleScenario("A lab inside a topic with a limit", ({ Given, And, When, Then }) => {
        Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
        And("the lecturer limited the tutor at {string} with {string}", limits);
        When("the lecturer asks what the tutor may do at {string}", (_, path: string) => (path === "" ? run("tutor") : run("tutor-limit", path)));
        Then("the command prints {string}", prints);
      });
      RuleScenario("A course with no tutor", ({ When, Then }) => {
        When("the lecturer asks what the tutor may do at {string}", (_, path: string) => (path === "" ? run("tutor") : run("tutor-limit", path)));
        Then("the command prints {string}", prints);
      });
    },
  );

  Rule("When a change moves, renames or removes something the AI tutor's limits name, the Studio shall move or remove the limit in the same change.", ({ RuleScenario }) => {
    RuleScenario("The topics change order", ({ Given, And, When, Then }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      And("the lecturer limited the tutor at {string} with {string}", limits);
      When("the lecturer puts {string} before {string}", async (_, first: string, second: string) =>
        accept(await authoring.planArrange({ action: "reorder", folder: "", order: [topicCalled(first), topicCalled(second)] })),
      );
      Then("the topic called {string} is the only one with the tutor off", (_, title: string) => expect(policy().rules).toEqual([{ where: topicCalled(title), hints: "off" }]));
      And("putting the change back restores ai.yaml as it was", async () => {
        const undo = await authoring.planUndo(authoring.history()[0].id);
        if (!undo.ok) throw new Error(undo.message);
        expect(await authoring.apply(undo.plan)).toEqual({ ok: true });
        expect(topicCalled("Week 2")).toBe("topic-02");
        expect(policy().rules).toEqual([{ where: "topic-02", hints: "off" }]);
      });
    });
    RuleScenario("A topic is removed", ({ Given, And, When, Then }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      And("the lecturer limited the tutor at {string} with {string}", limits);
      When("the lecturer removes {string}", async (_, item: string) => accept(await authoring.planArrange({ action: "remove", item })));
      Then("ai.yaml has no rules", () => expect(policy().rules).toEqual([]));
    });
    RuleScenario("A solution step gets another name", ({ Given, And, When, Then }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      And("the lecturer limited the tutor at {string} with {string}", limits);
      When("the lecturer renames the step {string} of {string} to {string}", async (_, step: string, lab: string, title: string) =>
        accept(await authoring.planLabStep(lab, { do: "retitle", file: step, title })),
      );
      Then("the only rule marks the renamed step as a solution", () => {
        const step = Object.keys(fs.snapshot()).find((path) => path.startsWith("topic-01/lab-01/02."))!;
        expect(step).not.toContain("Answers");
        expect(policy().rules).toEqual([{ where: `topic-01/lab-01/${step.slice("topic-01/lab-01/02.".length, -".md".length)}`, solution: true }]);
      });
    });
  });

  Rule("The Studio shall keep the AI tutor's limits so that Tutors builds and checks the course as it would without them.", ({ RuleScenario }) => {
    RuleScenario("The rules read the course the same", ({ Given, And, Then }) => {
      Given("the tutor is on at {string} with hints {string}", (_, level: string, hints: string) => run("tutor", `level=${level}|hints=${hints}`));
      And("the lecturer limited the tutor at {string} with {string}", limits);
      Then("the course's findings are the same as before the tutor", async () => {
        const plain = createAuthoring({ fs: new MemoryFileSystem(before), rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => "plan" });
        expect((await authoring.refresh()).findings).toEqual((await plain.refresh()).findings);
      });
    });
  });

  Rule("If the AI platform can't read ai.yaml, then the Studio shall say what it couldn't take and leave the file as it is.", ({ RuleScenario }) => {
    RuleScenario("A level spelled wrong by hand", ({ Given, When, Then, And }) => {
      Given("ai.yaml was written by hand with no hints", () => fs.write("ai.yaml", new TextEncoder().encode("# mine\nlevel: first-year\n")));
      When("the lecturer sets the tutor to {string}", (_, words: string) => run("tutor", words));
      Then("the command prints a line starting {string}", starts);
      And("ai.yaml is as it was", () => expect(fs.snapshot()["ai.yaml"]).toBe("# mine\nlevel: first-year\n"));
    });
  });
});
