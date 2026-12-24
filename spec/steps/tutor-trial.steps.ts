import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { ollamaModels } from "../../src/adapters/assistant/ollama/ollama-assistant.ts";
import { runHeadless } from "../../src/adapters/cli/headless/headless.ts";
import { runTutorAsk } from "../../src/adapters/cli/headless/tutor-ask.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { MemorySecrets } from "../../src/adapters/secrets/memory/memory-secrets.ts";
import { MemorySettings } from "../../src/adapters/settings/memory/memory-settings.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import { anthropicTutorModel } from "../../src/adapters/tutor/anthropic/anthropic-tutor-model.ts";
import { embeddedTutor } from "../../src/adapters/tutor/embedded/embedded-tutor.ts";
import { ollamaTutorModel } from "../../src/adapters/tutor/ollama/ollama-tutor-model.ts";
import { platformLimits } from "../../src/adapters/tutor/platform/platform-limits.ts";
import type { AuthoringPort } from "../../src/application/ports/authoring.ts";
import type { BuildOutcome } from "../../src/application/ports/course-build.ts";
import type { PreferencesPort } from "../../src/application/ports/preferences.ts";
import { chosenTutor } from "../../src/application/use-cases/assistant.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { createPreferences } from "../../src/application/use-cases/preferences.ts";
import { OLLAMA } from "../../src/domain/assistant.ts";
import { FakeClaude } from "../../tests/support/fake-claude.ts";
import { FakeOllama } from "../../tests/support/fake-ollama.ts";

const feature = await loadFeature("spec/features/tutor-trial.feature");
const COURSE = "/home/lecturer/web-dev";
const MODEL = "llama3.2:3b";
const SOLUTION = "Set total to zero, then add every number in the list to total until the list has no more numbers.";
const HINT = { depth: "hint", citations: ["topic-01/lab-01/Loops#0"], text: "Look at when the condition changes." };

describeFeature(feature, ({ Background, Rule }) => {
  let fs: MemoryFileSystem;
  let before: Record<string, string>;
  let authoring: AuthoringPort;
  let settings: MemorySettings;
  let preferences: PreferencesPort;
  let ollama: FakeOllama;
  let claude: FakeClaude;
  let builds: number;
  let lines: string[];
  let stops: boolean;

  /** What `tutors build` writes for this course, as far as the tutor reads it. */
  const build = async (): Promise<BuildOutcome> => {
    builds++;
    if (stops) return { ok: false, reason: "The Tutors generator stopped.", detail: "" };
    const files = fs.snapshot();
    const step = (id: string, file: string) => ({ type: "step", id, title: id, route: `/lab/{{COURSEURL}}/topic-01/lab-01/${id}`, contentMd: files[`topic-01/lab-01/${file}`] });
    const lab = {
      type: "lab",
      id: "lab-01",
      title: "Counting",
      route: "/lab/{{COURSEURL}}/topic-01/lab-01",
      los: [step("Loops", "01.Loops.md"), step("Answers", "02.Answers.md")],
    };
    const course = { type: "course", title: "Programming", los: [{ type: "topic", id: "topic-01", title: "Week 1", route: "/topic/{{COURSEURL}}/topic-01", los: [lab] }] };
    await fs.write("json/tutors.json", new TextEncoder().encode(JSON.stringify(course)));
    return { ok: true, folder: "json", generator: "tutors" };
  };
  const hasModel = (reply: object = HINT, running = true) => {
    ollama = new FakeOllama([{ name: MODEL, size: 2e9 }], { answer: JSON.stringify(reply), running });
    return preferences.setAssistant("ollama", MODEL);
  };
  const local = () => hasModel();
  const chooseClaude = async (key: string, allowed: boolean) => {
    claude = new FakeClaude(JSON.stringify(HINT), { key });
    await preferences.setAssistant("anthropic", "claude-opus-5-5");
    await preferences.setAssistantKey("sk-ant-good");
    await settings.set("remoteOptIn", allowed ? [COURSE] : []);
  };
  const asks = async (_: unknown, item: string, question: string) => {
    lines = [];
    await runTutorAsk(authoring, item, question, (line) => lines.push(line));
  };
  const prints = (_: unknown, line: string) => expect(lines, lines.join("\n")).toContain(line);
  const holdsNot = (_: unknown, words: string) => expect(lines.join("\n")).not.toContain(words);
  const built = (_: unknown, times: number) => expect(builds).toBe(times);

  Background(({ Given }) => {
    Given(
      "a first-year course whose lab {string} has the steps {string} and {string}, with the tutor on and {string} a solution",
      async (_, lab: string, first: string, second: string) => {
        fs = new MemoryFileSystem({
          "course.md": "# Programming\n",
          "topic-01/topic.md": "# Week 1\n",
          [`${lab}/01.${first}.md`]: `# ${first}\n\nA while loop ends when its condition is false.\n`,
          [`${lab}/02.${second}.md`]: `# ${second}\n\n${SOLUTION}\n`,
        });
        builds = 0;
        stops = false;
        settings = new MemorySettings({});
        claude = new FakeClaude();
        ollama = new FakeOllama();
        preferences = createPreferences({ settings, secrets: new MemorySecrets(), localModels: ollamaModels({ fetch: (...args) => ollama.fetch(...args) }) });
        const tutor = chosenTutor({
          preferences,
          course: COURSE,
          providers: {
            anthropic: (options) => embeddedTutor({ model: anthropicTutorModel({ ...options, fetch: claude.fetch }), name: options.model, local: false }),
            ollama: (options) => embeddedTutor({ model: ollamaTutorModel({ ...options, fetch: ollama.fetch }), name: options.model, local: true }),
          },
        });
        let plans = 0;
        authoring = createAuthoring({
          fs,
          rules: courseRules,
          assistant: noAssistant,
          telemetry: new LocalTelemetry(),
          newId: () => `plan-${++plans}`,
          tutorLimits: platformLimits,
          tutorTrial: { tutor, build },
        });
        await runHeadless(authoring, "tutor", () => {}, "level=first-year|hints=reviewed");
        await runHeadless(authoring, "tutor-limit", () => {}, `${lab} solutions=02.${second}.md`);
        before = fs.snapshot();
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
      Given("a model on this computer that gives a full explanation", () => hasModel({ ...HINT, depth: "explanation" }));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("nothing printed holds {string}", holdsNot);
    });
    RuleScenario("The model gives the solution away", ({ Given, When, Then, And }) => {
      Given("a model on this computer that recites the step {string}", () => hasModel({ ...HINT, text: SOLUTION }));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("nothing printed holds {string}", holdsNot);
    });
    RuleScenario("No answers in this topic", ({ Given, And, When, Then }) => {
      Given("the lecturer chose a model on this computer", local);
      And("the lecturer turned answers off in {string}", async (_, topic: string) => void (await runHeadless(authoring, "tutor-limit", () => {}, `${topic} hints=off`)));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("the model was asked nothing", () => expect(ollama.requests.filter((request) => request.url.endsWith("/api/chat"))).toEqual([]));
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
      Given("the lecturer chose Claude and allowed it to read the course", () => chooseClaude("sk-ant-good", true));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
  });

  Rule("The Studio shall keep nothing a lecturer asks the AI tutor, and write no file for it but the build Tutors makes.", ({ RuleScenario }) => {
    RuleScenario("The course after a question", ({ Given, When, Then, And }) => {
      Given("the lecturer chose a model on this computer", local);
      When("the lecturer asks at {string} {string}", asks);
      Then("the course's files are as they were, but for {string}", (_, folder: string) =>
        expect(Object.fromEntries(Object.entries(fs.snapshot()).filter(([path]) => !path.startsWith(`${folder}/`)))).toEqual(before),
      );
      And("nothing in the course holds {string}", (_, question: string) => expect(JSON.stringify(fs.snapshot())).not.toContain(question));
    });
  });

  Rule(
    "While the model chosen in Settings is on this computer, the Studio shall send a question for the AI tutor to Ollama on this computer and nowhere else.",
    ({ RuleScenario }) => {
      RuleScenario("Every request", ({ Given, When, Then }) => {
        Given("the lecturer chose a model on this computer", local);
        When("the lecturer asks at {string} {string}", asks);
        Then("every request went to Ollama on this computer, with no Origin", () => {
          expect(ollama.requests.length).toBeGreaterThan(0);
          for (const request of ollama.requests) {
            expect(request.url.startsWith(`${OLLAMA}/`)).toBe(true);
            expect(request.origin).toBeUndefined();
          }
          expect(claude.requests).toEqual([]);
        });
      });
      RuleScenario("The solution isn't in what the model is sent", ({ Given, When, Then }) => {
        Given("the lecturer chose a model on this computer", local);
        When("the lecturer asks at {string} {string}", asks);
        Then("no request holds the text of the step {string}", () => {
          expect(ollama.sent()).toContain("A while loop ends");
          expect(ollama.sent()).not.toContain("Set total to zero");
        });
      });
    },
  );

  Rule(
    "If the lecturer has not allowed Claude to read the course, then the Studio shall send none of a question for the AI tutor and say where to allow it.",
    ({ RuleScenario }) => {
      RuleScenario("Claude chosen, course not allowed", ({ Given, When, Then, And }) => {
        Given("the lecturer chose Claude and hasn't allowed it to read the course", () => chooseClaude("sk-ant-good", false));
        When("the lecturer asks at {string} {string}", asks);
        Then("the command prints {string}", prints);
        And("Claude was sent nothing", () => expect(claude.requests).toEqual([]));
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
        fs.write(`topic-01/lab-01/01.${step}.md`, new TextEncoder().encode(`# ${step}\n\nA loop runs while its condition holds.\n`)),
      );
      And("the lecturer asks again there {string}", (_, question: string) => asks(_, "topic-01/lab-01", question));
      Then("Tutors built the course {number} times", built);
    });
  });

  Rule("If the AI tutor can't be asked, then the Studio shall say why in a sentence that tells the lecturer what to do.", ({ RuleScenario }) => {
    RuleScenario("No model chosen", ({ Given, When, Then, And }) => {
      Given("the lecturer chose no assistant", () => preferences.setAssistant("none", ""));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
      And("Tutors built the course {number} times", built);
    });
    RuleScenario("Ollama isn't running", ({ Given, When, Then }) => {
      Given("the lecturer chose a model on this computer that isn't running", () => hasModel(HINT, false));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
    RuleScenario("Claude refuses the key", ({ Given, When, Then }) => {
      Given("the lecturer chose Claude with a key it refuses", () => chooseClaude("another-key", true));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
    RuleScenario("Tutors can't build the course", ({ Given, And, When, Then }) => {
      Given("the lecturer chose a model on this computer", local);
      And("Tutors stops before the course is built", () => void (stops = true));
      When("the lecturer asks at {string} {string}", asks);
      Then("the command prints {string}", prints);
    });
  });
});
