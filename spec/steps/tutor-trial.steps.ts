import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { OLLAMA } from "../../src/domain/assistant.ts";
import { HINT, SOLUTION, TutorCourse } from "../../tests/support/tutor-course.ts";

const feature = await loadFeature("spec/features/tutor-trial.feature");

describeFeature(feature, ({ Background, Rule }) => {
  let course: TutorCourse;
  let before: Record<string, string>;

  const local = () => course.chooseLocal();
  const asks = (_: unknown, item: string, question: string) => course.ask(item, question);
  const prints = (_: unknown, line: string) => expect(course.lines, course.lines.join("\n")).toContain(line);
  const holdsNot = (_: unknown, words: string) => expect(course.lines.join("\n")).not.toContain(words);
  const built = (_: unknown, times: number) => expect(course.builds).toBe(times);

  Background(({ Given }) => {
    Given(
      "a first-year course whose lab {string} has the steps {string} and {string}, with the tutor on and {string} a solution",
      async (_, _lab: string, first: string, second: string) => {
        course = await TutorCourse.opened(first, second);
        before = course.fs.snapshot();
      },
    );
  });

  Rule(
    "When a lecturer asks the AI tutor a question at a place in the course, the Studio shall show what the AI platform would answer a student there and what in the course it relied on.",
    ({ RuleScenario }) => {
      RuleScenario("A question about the lab", ({ Given, When, Then, And }) => {
        Given("the lecturer chose a model on this computer", local);
        When("the lecturer asks at {string} {string}", asks);
        Then("the command prints {string}", prints);
        And("the command prints {string}", prints);
      });
      RuleScenario("A question on one step", ({ Given, When, Then }) => {
        Given("the lecturer chose a model on this computer", local);
        When("the lecturer asks at {string} {string}", asks);
        Then("the command prints {string}", prints);
      });
    },
  );

  Rule("If the AI platform stops an answer, then the Studio shall say why and show none of it.", ({ RuleScenario }) => {
    RuleScenario("The model explains where only a hint is allowed", ({ Given, When, Then, And }) => {
      Given("a model on this computer that gives a full explanation", () => course.chooseLocal({ ...HINT, depth: "explanation" }));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("nothing printed holds {string}", holdsNot);
    });
    RuleScenario("The model gives the solution away", ({ Given, When, Then, And }) => {
      Given("a model on this computer that recites the step {string}", () => course.chooseLocal({ ...HINT, text: SOLUTION }));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("nothing printed holds {string}", holdsNot);
    });
    RuleScenario("No answers in this topic", ({ Given, And, When, Then }) => {
      Given("the lecturer chose a model on this computer", local);
      And("the lecturer turned answers off in {string}", async (_, topic: string) => course.run("tutor-limit", `${topic} hints=off`));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("the model was asked nothing", () => expect(course.ollama.requests.filter((request) => request.url.endsWith("/api/chat"))).toEqual([]));
    });
  });

  Rule("The Studio shall show with each reply from the AI tutor the limit that applied and the model that spoke.", ({ RuleScenario }) => {
    RuleScenario("A lab in a course for first years", ({ Given, When, Then, And }) => {
      Given("the lecturer chose a model on this computer", local);
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("the command prints {string}", prints);
    });
    RuleScenario("Claude names no weights", ({ Given, When, Then }) => {
      Given("the lecturer chose Claude and allowed it to read the course", () => course.chooseClaude("sk-ant-good", true));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
  });

  Rule("The Studio shall keep nothing a lecturer asks the AI tutor until they judge the answer, and write no file for asking but the build Tutors makes.", ({ RuleScenario }) => {
    RuleScenario("The course after a question", ({ Given, When, Then, And }) => {
      Given("the lecturer chose a model on this computer", local);
      When("the lecturer asks at {string} {string}", asks);
      Then("the course's files are as they were, but for {string}", (_, folder: string) =>
        expect(Object.fromEntries(Object.entries(course.fs.snapshot()).filter(([path]) => !path.startsWith(`${folder}/`)))).toEqual(before),
      );
      And("nothing in the course holds {string}", (_, question: string) => expect(JSON.stringify(course.fs.snapshot())).not.toContain(question));
    });
  });

  Rule(
    "While the model chosen in Settings is on this computer, the Studio shall send a question for the AI tutor to Ollama on this computer and nowhere else.",
    ({ RuleScenario }) => {
      RuleScenario("Every request", ({ Given, When, Then }) => {
        Given("the lecturer chose a model on this computer", local);
        When("the lecturer asks at {string} {string}", asks);
        Then("every request went to Ollama on this computer, with no Origin", () => {
          expect(course.ollama.requests.length).toBeGreaterThan(0);
          for (const request of course.ollama.requests) {
            expect(request.url.startsWith(`${OLLAMA}/`)).toBe(true);
            expect(request.origin).toBeUndefined();
          }
          expect(course.claude.requests).toEqual([]);
        });
      });
      RuleScenario("The solution isn't in what the model is sent", ({ Given, When, Then }) => {
        Given("the lecturer chose a model on this computer", local);
        When("the lecturer asks at {string} {string}", asks);
        Then("no request holds the text of the step {string}", () => {
          expect(course.ollama.sent()).toContain("A while loop ends");
          expect(course.ollama.sent()).not.toContain("Set total to zero");
        });
      });
    },
  );

  Rule(
    "If the lecturer has not allowed Claude to read the course, then the Studio shall send none of a question for the AI tutor and say where to allow it.",
    ({ RuleScenario }) => {
      RuleScenario("Claude chosen, course not allowed", ({ Given, When, Then, And }) => {
        Given("the lecturer chose Claude and hasn't allowed it to read the course", () => course.chooseClaude("sk-ant-good", false));
        When("the lecturer asks at {string} {string}", asks);
        Then("the command prints {string}", prints);
        And("Claude was sent nothing", () => expect(course.claude.requests).toEqual([]));
      });
    },
  );

  Rule("When a lecturer asks the AI tutor a question after the course changed, the Studio shall have Tutors build the course first.", ({ RuleScenario }) => {
    RuleScenario("Two questions, a change, and a third", ({ Given, When, And, Then }) => {
      Given("the lecturer chose a model on this computer", local);
      When("the lecturer asks at {string} {string}", asks);
      And("the lecturer asks at {string} {string}", asks);
      Then("Tutors built the course {number} time", built);
      When("the lecturer changes the step {string}", (_, step: string) =>
        course.fs.write(`topic-01/lab-01/01.${step}.md`, new TextEncoder().encode(`# ${step}\n\nA loop runs while its condition holds.\n`)),
      );
      And("the lecturer asks again there {string}", (_, question: string) => asks(_, "topic-01/lab-01", question));
      Then("Tutors built the course {number} times", built);
    });
  });

  Rule("If the AI tutor can't be asked, then the Studio shall say why in a sentence that tells the lecturer what to do.", ({ RuleScenario }) => {
    RuleScenario("No model chosen", ({ Given, When, Then, And }) => {
      Given("the lecturer chose no assistant", () => course.chooseNone());
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("Tutors built the course {number} times", built);
    });
    RuleScenario("Ollama isn't running", ({ Given, When, Then }) => {
      Given("the lecturer chose a model on this computer that isn't running", () => course.chooseLocal(HINT, false));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
    RuleScenario("Claude refuses the key", ({ Given, When, Then }) => {
      Given("the lecturer chose Claude with a key it refuses", () => course.chooseClaude("another-key", true));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
    RuleScenario("Tutors can't build the course", ({ Given, And, When, Then }) => {
      Given("the lecturer chose a model on this computer", local);
      And("Tutors stops before the course is built", () => void (course.stops = true));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
  });
});
