import { languageModelContract } from "@tutors-ai/testing";
import { anthropicTutorModel } from "../../src/adapters/tutor/anthropic/anthropic-tutor-model.ts";
import { ollamaTutorModel } from "../../src/adapters/tutor/ollama/ollama-tutor-model.ts";
import { FakeClaude } from "../support/fake-claude.ts";
import { FakeOllama } from "../support/fake-ollama.ts";

/** The AI platform's own contract for a model: an adapter may stand behind its tutor only when this passes (ADR 0087). */
const answer = JSON.stringify({ depth: "hint", citations: ["m1"], text: "Look at the condition." });
const models = [{ name: "llama3.2:3b", size: 2e9 }];
const slowerThanMs = 400;

const ollama = (options: ConstructorParameters<typeof FakeOllama>[1]) => ollamaTutorModel({ model: "llama3.2:3b", fetch: new FakeOllama(models, { answer, ...options }).fetch });
languageModelContract("tutor/ollama", { working: () => ollama({}), unreachable: () => ollama({ running: false }), slow: () => ollama({ slowMs: slowerThanMs }), slowerThanMs });

const claude = (options: ConstructorParameters<typeof FakeClaude>[1]) =>
  anthropicTutorModel({ apiKey: "sk-ant-good", model: "claude-opus-5-5", fetch: new FakeClaude(answer, options).fetch });
languageModelContract("tutor/anthropic", { working: () => claude({}), unreachable: () => claude({ running: false }), slow: () => claude({ slowMs: slowerThanMs }), slowerThanMs });
