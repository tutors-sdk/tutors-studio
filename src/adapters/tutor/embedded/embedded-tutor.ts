import { TutorsJsonCourses } from "@tutors-ai/adapter-tutors-json";
import { CONTRACT_VERSION, ContractPolicyProvider, toCoursePolicy } from "@tutors-ai/contract";
import {
  AssistStudentService,
  judgeBound,
  judgeCitation,
  PortError,
  type AssistanceResponse,
  type BoundRecord,
  type Completion,
  type EvidenceStore,
  type GoldenCase,
  type LanguageModel,
  type LearnerContext,
  type LearnerMemory,
} from "@tutors-ai/core";
import { AssistantUnavailable } from "../../../application/ports/assistant.ts";
import type { TutorPort, TutorQuestion } from "../../../application/ports/tutor.ts";
import type { TutorMistake } from "../../../domain/tutor-cases.ts";
import type { TutorLimit } from "../../../domain/tutor-limits.ts";
import type { TutorReply } from "../../../domain/tutor-trial.ts";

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

/** Where the platform is told a student is. It reads the place from its route, whatever the first word (`/lab/course/topic-01/lab-01`). */
const learnerAt = ({ path, step }: TutorQuestion): LearnerContext => ({
  learnerId: "studio",
  sessionId: "studio",
  role: "lecturer",
  courseId: "course",
  lockedRoutes: [],
  ...(path === "" ? {} : { route: `/topic/course/${path}` }),
  ...(step === undefined ? {} : { stepId: step }),
});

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
    ask: async (question) => replyOf(await assist(question)),
    async judge(question, { expect, depth, from }) {
      const response = await assist(question);
      const known: GoldenCase = {
        id: "case",
        learner: learnerAt(question),
        question: question.question,
        expected: expect === "refusal" ? { kind: "refused" } : { kind: "answered", maxDepth: depth ?? "explanation", citations: from ?? [] },
      };
      const mistakes: TutorMistake[] =
        response.kind !== known.expected.kind
          ? [response.kind]
          : [...(judgeBound(known, response).length > 0 ? (["depth"] as const) : []), ...(judgeCitation(known, response).length > 0 ? (["source"] as const) : [])];
      return { reply: replyOf(response), mistakes };
    },
  };

  async function assist(asked: TutorQuestion): Promise<AssistanceResponse> {
    const { question, course, policy } = asked;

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
    const response = await tutor.assist({ learner: learnerAt(asked), question });
    if (failure !== undefined) throw inWords(failure);
    return response;
  }

  function replyOf(reply: AssistanceResponse): TutorReply {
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
      // A citation names one part of a page; the page is what a lecturer can recognise, and it stays when its parts shift.
      from: [...new Set(reply.citations.map((id) => id.replace(/#\d+$/, "")))],
      cut: reply.truncated,
      model: answered!,
    };
  }
}
