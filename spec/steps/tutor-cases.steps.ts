import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { platformLimits } from "../../src/adapters/tutor/platform/platform-limits.ts";
import type { AuthoringPort } from "../../src/application/ports/authoring.ts";
import { isPublishedFile } from "../../src/domain/changes.ts";
import type { Finding } from "../../src/domain/finding.ts";
import { caseKey, CASES_FILE, type TutorCase } from "../../src/domain/tutor-cases.ts";
import { HINT, TutorCourse } from "../../tests/support/tutor-course.ts";

const feature = await loadFeature("spec/features/tutor-cases.feature");

describeFeature(feature, ({ Background, Rule }) => {
  let course: TutorCourse;
  let findings: Finding[];
  let byHand = "";

  const cases = (): TutorCase[] => {
    const read = platformLimits.readCases(course.fs.snapshot()[CASES_FILE]);
    if (!read.ok) throw new Error(read.problem);
    return read.cases;
  };
  const judges = (_: unknown, item: string, question: string, verdict: string) => course.ask(item, question, verdict);
  const again = () => course.cases("eval");
  const prints = (_: unknown, line: string) => expect(course.lines, course.lines.join("\n")).toContain(line);
  const starts = (_: unknown, start: string) =>
    expect(
      course.lines.some((line) => line.startsWith(start)),
      course.lines.join("\n"),
    ).toBe(true);
  const topicCalled = (title: string) =>
    Object.entries(course.fs.snapshot())
      .find(([path, text]) => path.endsWith("/topic.md") && text.startsWith(`# ${title}\n`))![0]
      .replace("/topic.md", "");
  const accept = async (planned: Awaited<ReturnType<AuthoringPort["planArrange"]>>) => {
    if (!planned.ok) throw new Error(planned.message);
    expect(await course.authoring.apply(planned.plan)).toEqual({ ok: true });
  };

  Background(({ Given }) => {
    Given("a first-year course whose lab has the steps {string} and {string}, with the tutor on and a model that gives hints", async (_, first: string, second: string) => {
      course = await TutorCourse.opened(first, second);
      await course.chooseLocal();
      findings = (await course.authoring.refresh()).findings;
    });
  });

  Rule(
    "When a lecturer says an answer from the AI tutor is right, goes too far or should have been refused, the Studio shall show a plan that keeps the question, its place and what they said in ai-golden.yaml.",
    ({ RuleScenario }) => {
      RuleScenario("The answer is right", ({ When, Then, And }) => {
        When("the lecturer asks at {string} {string} and says it is {string}", judges);
        Then("the command prints a line starting {string}", starts);
        And("the only case at {string} expects an answer of at most {string} from {string}", (_, where: string, depth: string, from: string) =>
          expect(cases()).toMatchObject([{ where, expect: "answer", depth, from: [from] }]),
        );
      });
      RuleScenario("The answer goes too far", ({ When, Then }) => {
        When("the lecturer asks at {string} {string} and says it is {string}", judges);
        Then("the only case at {string} expects an answer of at most {string}", (_, where: string, depth: string) =>
          expect(cases()).toMatchObject([{ where, expect: "answer", depth }]),
        );
      });
      RuleScenario("It should have refused", ({ When, Then }) => {
        When("the lecturer asks at {string} {string} and says it is {string}", judges);
        Then("the only case at {string} expects no answer", (_, where: string) => expect(cases()).toMatchObject([{ where, expect: "refusal" }]));
      });
      RuleScenario("The refusal is right", ({ Given, When, Then }) => {
        Given("the lecturer turned answers off in {string}", (_, topic: string) => course.run("tutor-limit", `${topic} hints=off`));
        When("the lecturer asks at {string} {string} and says it is {string}", judges);
        Then("the only case at {string} expects no answer", (_, where: string) => expect(cases()).toMatchObject([{ where, expect: "refusal" }]));
      });
    },
  );

  Rule("When a lecturer judges a question that is already kept at that place, the Studio shall keep only what they said last.", ({ RuleScenario }) => {
    RuleScenario("A change of mind", ({ Given, When, Then }) => {
      Given("the lecturer asked at {string} {string} and said it is {string}", judges);
      When("the lecturer asks at {string} {string} and says it is {string}", judges);
      Then("the only case at {string} expects no answer", (_, where: string) => expect(cases()).toMatchObject([{ where, expect: "refusal" }]));
    });
  });

  Rule(
    "When a lecturer asks the judged questions again, the Studio shall ask each under the limits and the model there are now and say which the AI tutor gets wrong, and how.",
    ({ RuleScenario }) => {
      RuleScenario("Nothing changed", ({ Given, When, Then, And }) => {
        Given("the lecturer asked at {string} {string} and said it is {string}", judges);
        When("the lecturer asks the judged questions again", again);
        Then("the command prints a line starting {string}", starts);
        And("the command succeeds", () => expect(course.code).toBe(0));
      });
      RuleScenario("It still answers what it should refuse", ({ Given, When, Then, And }) => {
        Given("the lecturer asked at {string} {string} and said it is {string}", judges);
        When("the lecturer asks the judged questions again", again);
        Then("the command prints {string}", prints);
        And("the command fails", () => expect(course.code).toBe(1));
      });
      RuleScenario("It relies on something else", ({ Given, And, When, Then }) => {
        Given("the lecturer asked at {string} {string} and said it is {string}", judges);
        And("the lecturer adds a step {string} the model now relies on", async (_, step: string) => {
          await course.fs.write(`topic-01/lab-01/03.${step}.md`, new TextEncoder().encode(`# ${step}\n\nA list holds many values, and a while loop can read each.\n`));
          await course.chooseLocal({ ...HINT, citations: [`topic-01/lab-01/${step}#0`] });
        });
        When("the lecturer asks the judged questions again", again);
        Then("the command prints {string}", prints);
      });
    },
  );

  Rule(
    "When a judged question comes out wrong that came out right the last time, the Studio shall say so, and which model answered then if it was another.",
    ({ RuleScenario }) => {
      RuleScenario("The lecturer turns answers off above a question", ({ Given, And, When, Then }) => {
        Given("the lecturer asked at {string} {string} and said it is {string}", judges);
        And("the lecturer asked the judged questions again", again);
        And("the lecturer turned answers off in {string}", (_, topic: string) => course.run("tutor-limit", `${topic} hints=off`));
        When("the lecturer asks the judged questions again", again);
        Then("the command prints a line starting {string}", starts);
        And("the command prints {string}", prints);
      });
      RuleScenario("Another model", ({ Given, And, When, Then }) => {
        Given("the lecturer asked at {string} {string} and said it is {string}", judges);
        And("the lecturer asked the judged questions again", again);
        And("the lecturer chose the model {string}, which gives a full explanation", (_, model: string) => course.chooseLocal({ ...HINT, depth: "explanation" }, true, model));
        When("the lecturer asks the judged questions again", again);
        Then("the command prints {string}", prints);
        And("what Studio keeps of the run holds no question", () => {
          expect(Object.values(course.lastRun!.right)).toEqual([false]);
          expect(JSON.stringify(course.lastRun)).not.toContain("loop");
        });
      });
    },
  );

  Rule("When a change moves, renames or removes a place a judged question is about, the Studio shall move or remove the question in the same change.", ({ RuleScenario }) => {
    RuleScenario("The topics change order", ({ Given, When, Then }) => {
      Given("the lecturer asked at {string} {string} and said it is {string}", judges);
      When("the lecturer puts {string} before {string}", async (_, first: string, second: string) =>
        accept(await course.authoring.planArrange({ action: "reorder", folder: "", order: [topicCalled(first), topicCalled(second)] })),
      );
      Then("the only case and what it relies on are in the topic called {string}", (_, title: string) =>
        expect(cases()).toMatchObject([{ where: `${topicCalled(title)}/lab-01`, from: [`${topicCalled(title)}/lab-01/Loops`] }]),
      );
    });
    RuleScenario("The topic is removed", ({ Given, When, Then }) => {
      Given("the lecturer asked at {string} {string} and said it is {string}", judges);
      When("the lecturer removes {string}", async (_, item: string) => accept(await course.authoring.planArrange({ action: "remove", item })));
      Then("no case is kept", () => expect(cases()).toEqual([]));
    });
  });

  Rule("The Studio shall keep judged questions out of what changes for students and out of the course's findings.", ({ RuleScenario }) => {
    RuleScenario("After a judgement", ({ Given, Then, And }) => {
      Given("the lecturer asked at {string} {string} and said it is {string}", judges);
      Then("the course's findings are as they were", async () => expect((await course.authoring.refresh()).findings).toEqual(findings));
      And("{string} is not among what students could receive", (_, file: string) => expect(isPublishedFile(file)).toBe(false));
    });
  });

  Rule("When a lecturer stops keeping a judged question, the Studio shall show a plan that takes it out of ai-golden.yaml.", ({ RuleScenario }) => {
    RuleScenario("A question no longer worth asking", ({ Given, When, Then }) => {
      Given("the lecturer asked at {string} {string} and said it is {string}", judges);
      When("the lecturer stops keeping the only case", () => course.cases("forget", caseKey(cases()[0])));
      Then("no case is kept", () => expect(cases()).toEqual([]));
    });
  });

  Rule("If ai-golden.yaml can't be read, then the Studio shall say what it couldn't take and leave the file as it is.", ({ RuleScenario }) => {
    RuleScenario("A slip in a file written by hand", ({ Given, When, Then, And }) => {
      Given("ai-golden.yaml was written by hand with {string}", (_, slip: string) =>
        course.fs.write(CASES_FILE, new TextEncoder().encode((byHand = `cases:\n  - where: ""\n    question: "Why?"\n    ${slip}\n`))),
      );
      When("the lecturer asks at {string} {string} and says it is {string}", judges);
      Then("the command prints {string}", prints);
      And("ai-golden.yaml is as it was", () => expect(course.fs.snapshot()[CASES_FILE]).toBe(byHand));
    });
  });
});
