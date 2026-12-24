import { TutorsJsonCourses } from "@tutors-ai/adapter-tutors-json";
import { CONTRACT_VERSION, ContractPolicyProvider, toCoursePolicy } from "@tutors-ai/contract";
import { AssistStudentService, PortError, type BoundRecord, type Completion, type EvidenceStore, type LanguageModel, type LearnerMemory } from "@tutors-ai/core";
import { AssistantUnavailable } from "../../../application/ports/assistant.ts";
import type { TutorPort } from "../../../application/ports/tutor.ts";
import type { TutorLimit } from "../../../domain/tutor-limits.ts";

/** What a lecturer tries says nothing about a student, so none of it is kept. */
const evidence: EvidenceStore = {
  append: async (entry) => ({ ...entry, sequence: 0, recordedAt: entry.observedAt }),
  read: async () => [],
  courses: async () => [],
  expire: async () => 0,
};
const memory: LearnerMemory = { recall: async () => [], remember: async () => {}, expire: async () => 0 };

/** A model on a laptop may first have to load, which takes longer than any answer. */
const MODEL_TIMEOUT_MS = 180_000;

const FAILURE_WORDS: Record<PortError["kind"], string> = {
  timeout: "The model took too long to answer. Try again, or choose a smaller model in Settings.",
  unavailable: "The model couldn't be reached. Check that it is running, then try again.",
  rejected: "The model chosen in Settings couldn't take the question. Choose another model there.",
  "invalid-response": "The model didn't answer in the form the tutor needs. Try again, or choose a larger model in Settings.",
};

/** Why the model didn't answer, in the words of whichever adapter knows best. */
function inWords(failure: unknown): unknown {
  if (!PortError.is(failure)) return failure;
  return failure.cause instanceof AssistantUnavailable ? failure.cause : new AssistantUnavailable(FAILURE_WORDS[failure.kind]);
}

const limitOf = (bound: BoundRecord): TutorLimit => ({ hints: bound.hints, depth: bound.maxDepth, from: [...bound.rules] });

export interface EmbeddedTutorOptions {
  model: LanguageModel;
  name: string;
  /** Whether the model runs on this computer. */
  local: boolean;
}

/**
 * The platform's own tutor, run inside Studio over the course as Tutors just built it (ADR 0087): the same
 * core, the same checks on every answer and the same reading of tutors.json as the service beside the reader.
 */
export function embeddedTutor({ model, name, local }: EmbeddedTutorOptions): TutorPort {
  return {
    capabilities: () => ({ local, model: name }),
    problem: async () => null,
    async ask({ question, path, step, course, policy }) {
      /** The core answers "model-unavailable" for any failure; the lecturer needs to know which. */
      let failure: unknown;
      const watched: LanguageModel = {
        complete: async (request): Promise<Completion> => {
          try {
            return await model.complete(request);
          } catch (error) {
            failure = error;
            throw error;
          }
        },
        stream: (request) => model.stream(request),
      };
      const clock = { now: () => new Date() };
      const courses = new TutorsJsonCourses({
        // The generator doesn't publish ai.yaml yet, so the course gets the policy it will publish (docs/adr/0087).
        load: async () => ({ ...(course as object), ai: { contract: CONTRACT_VERSION, ...policy } }),
        parsePolicy: toCoursePolicy,
        clock,
      });
      const tutor = new AssistStudentService({
        policies: new ContractPolicyProvider(),
        courses,
        content: courses,
        model: watched,
        memory,
        evidence,
        clock,
        config: { source: "tutors-studio", modelTimeoutMs: MODEL_TIMEOUT_MS, memoryRecallLimit: 0 },
      });
      const reply = await tutor.assist({
        // The platform reads a place from its route, whatever the first word of it (`/lab/course/topic-01/lab-01`).
        learner: {
          learnerId: "studio",
          sessionId: "studio",
          role: "lecturer",
          courseId: "course",
          lockedRoutes: [],
          ...(path === "" ? {} : { route: `/topic/course/${path}` }),
          ...(step === undefined ? {} : { stepId: step }),
        },
        question,
      });
      if (failure !== undefined) throw inWords(failure);
      const { bound, model: spoke } = reply.trace;
      // A model that runs elsewhere names no weights, whatever its adapter puts there to satisfy the port.
      const answered = spoke === null ? null : { name: spoke.name, digest: local ? spoke.digest : null };
      if (reply.kind === "refused") return { kind: "refused", reason: reply.reason, limit: bound === null ? null : limitOf(bound), model: answered };
      return {
        kind: "answered",
        text: reply.text,
        depth: reply.depth,
        limit: limitOf(bound!),
        sources: [...new Set(reply.sources.map((source) => source.title))],
        cut: reply.truncated,
        model: answered!,
      };
    },
  };
}
