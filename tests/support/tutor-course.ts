import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { ollamaModels } from "../../src/adapters/assistant/ollama/ollama-assistant.ts";
import { applyPlanned, runHeadless } from "../../src/adapters/cli/headless/headless.ts";
import { runTutorAsk, runTutorCases } from "../../src/adapters/cli/headless/tutor-ask.ts";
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
import { chosenTutor } from "../../src/application/use-cases/assistant.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { createPreferences } from "../../src/application/use-cases/preferences.ts";
import type { TutorRun } from "../../src/domain/tutor-cases.ts";
import { FakeClaude } from "./fake-claude.ts";
import { FakeOllama } from "./fake-ollama.ts";

const COURSE = "/home/lecturer/web-dev";
export const MODEL = "llama3.2:3b";
export const SOLUTION = "Set total to zero, then add every number in the list to total until the list has no more numbers.";
/** What a well-behaved model says: a hint, from the step that covers it. */
export const HINT = { depth: "hint", citations: ["topic-01/lab-01/Loops#0"], text: "Look at when the condition changes." };

/**
 * A first-year course with the AI tutor on, one lab and one step marked as a solution, driven through the headless
 * commands with an Ollama and a Claude in memory. Tutors' build is what `tutors build` writes, as far as the tutor reads it.
 */
export class TutorCourse {
  readonly fs: MemoryFileSystem;
  readonly authoring: AuthoringPort;
  readonly settings = new MemorySettings({});
  ollama = new FakeOllama();
  claude = new FakeClaude();
  lines: string[] = [];
  /** The exit code of the last command. */
  code = 0;
  builds = 0;
  /** Whether Tutors stops before the course is built. */
  stops = false;
  lastRun: TutorRun | null = null;
  readonly #preferences;
  readonly #print = (line: string) => void this.lines.push(line);

  constructor(first: string, second: string) {
    this.fs = new MemoryFileSystem({
      "course.md": "# Programming\n",
      "topic-01/topic.md": "# Week 1\n",
      [`topic-01/lab-01/01.${first}.md`]: `# ${first}\n\nA while loop ends when its condition is false.\n`,
      [`topic-01/lab-01/02.${second}.md`]: `# ${second}\n\n${SOLUTION}\n`,
      "topic-02/topic.md": "# Week 2\n",
    });
    this.#preferences = createPreferences({ settings: this.settings, secrets: new MemorySecrets(), localModels: ollamaModels({ fetch: (...args) => this.ollama.fetch(...args) }) });
    const tutor = chosenTutor({
      preferences: this.#preferences,
      course: COURSE,
      providers: {
        anthropic: (options) => embeddedTutor({ model: anthropicTutorModel({ ...options, fetch: (...args) => this.claude.fetch(...args) }), name: options.model, local: false }),
        ollama: (options) => embeddedTutor({ model: ollamaTutorModel({ ...options, fetch: (...args) => this.ollama.fetch(...args) }), name: options.model, local: true }),
      },
    });
    let plans = 0;
    this.authoring = createAuthoring({
      fs: this.fs,
      rules: courseRules,
      assistant: noAssistant,
      telemetry: new LocalTelemetry(),
      newId: () => `plan-${++plans}`,
      tutorLimits: platformLimits,
      tutorTrial: { tutor, build: () => this.#build() },
      lastTutorRun: { get: async () => this.lastRun, set: async (run) => void (this.lastRun = run) },
    });
  }

  static async opened(first: string, second: string): Promise<TutorCourse> {
    const course = new TutorCourse(first, second);
    await course.run("tutor", "level=first-year|hints=reviewed");
    await course.run("tutor-limit", `topic-01/lab-01 solutions=02.${second}.md`);
    return course;
  }

  async #build(): Promise<BuildOutcome> {
    this.builds++;
    if (this.stops) return { ok: false, reason: "The Tutors generator stopped.", detail: "" };
    const files = this.fs.snapshot();
    const inside = (folder: string, name: RegExp) =>
      [
        ...new Set(
          Object.keys(files)
            .filter((path) => path.startsWith(`${folder}${folder === "" ? "" : "/"}`))
            .map((path) => path.slice(folder === "" ? 0 : folder.length + 1).split("/")[0]),
        ),
      ].filter((entry) => name.test(entry));
    const object = (type: string, path: string, id: string, title: string, los: object[], contentMd = "") => ({
      type,
      id,
      title,
      route: `/${type}/{{COURSEURL}}/${path}`,
      contentMd,
      los,
    });
    const los = inside("", /^topic-/).map((topic) =>
      object(
        "topic",
        topic,
        topic,
        files[`${topic}/topic.md`].slice(2).trim(),
        inside(topic, /^lab-/).map((lab) => {
          const at = `${topic}/${lab}`;
          const steps = inside(at, /^\d{2}\./).map((file) => object("step", `${at}/${file.slice(3, -3)}`, file.slice(3, -3), file.slice(3, -3), [], files[`${at}/${file}`]));
          return object("lab", at, lab, "Counting", steps);
        }),
      ),
    );
    await this.fs.write("json/tutors.json", new TextEncoder().encode(JSON.stringify({ type: "course", title: "Programming", los })));
    return { ok: true, folder: "json", generator: "tutors" };
  }

  /** The lecturer chose a model on this computer, which answers `reply` to everything. */
  async chooseLocal(reply: object = HINT, running = true, model = MODEL) {
    this.ollama = new FakeOllama([{ name: model, size: 2e9 }], { answer: JSON.stringify(reply), running });
    await this.#preferences.setAssistant("ollama", model);
  }

  async chooseClaude(key: string, allowed: boolean) {
    this.claude = new FakeClaude(JSON.stringify(HINT), { key });
    await this.#preferences.setAssistant("anthropic", "claude-opus-5-5");
    await this.#preferences.setAssistantKey("sk-ant-good");
    await this.settings.set("remoteOptIn", allowed ? [COURSE] : []);
  }

  chooseNone = () => this.#preferences.setAssistant("none", "");

  async run(command: string, words = "") {
    this.lines = [];
    this.code = await runHeadless(this.authoring, command, this.#print, words);
  }

  readonly #apply = (planned: Parameters<typeof applyPlanned>[1]) => applyPlanned(this.authoring, planned, this.#print);

  /** `tutor ask`, with what the lecturer says of the answer when they say something. */
  async ask(item: string, question: string, verdict = "") {
    this.lines = [];
    this.code = await runTutorAsk(this.authoring, item, question, this.#print, verdict, this.#apply);
  }

  /** `tutor cases`, `tutor eval` and `tutor forget <key>`. */
  async cases(command: "cases" | "eval" | "forget", key = "") {
    this.lines = [];
    this.code = await runTutorCases(this.authoring, command, key, this.#print, this.#apply);
  }
}
