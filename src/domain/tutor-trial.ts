/**
 * A lecturer trying the AI tutor on their own course (STU-0586 to STU-0592, ADR 0087): what came back, and the
 * sentences for it. The answer and every refusal are the platform's; nothing here decides one. Pure.
 */
import type { TutorDepth, TutorLimit } from "./tutor-limits.ts";

/** The model that answered. `digest` names its exact weights, where it runs somewhere that can say. */
export interface TutorModel {
  name: string;
  digest: string | null;
}

export type TutorRefusal =
  | "empty-question"
  | "no-policy"
  | "invalid-policy"
  | "hints-off"
  | "no-material"
  | "depth-exceeded"
  | "citation-outside-material"
  | "no-citation"
  | "solution-disclosed"
  | "model-unavailable";

/** `sources` are the titles of what an answer relied on, `from` their published paths. */
export type TutorReply =
  | { kind: "answered"; text: string; depth: TutorDepth; limit: TutorLimit; sources: string[]; from: string[]; cut: boolean; model: TutorModel }
  | { kind: "refused"; reason: TutorRefusal; limit: TutorLimit | null; model: TutorModel | null };

/** What a student would be told no for, in a lecturer's words. */
export const REFUSAL_WORDS: Record<TutorRefusal, string> = {
  "empty-question": "Type a question first.",
  "no-policy": "This course has no AI tutor.",
  "invalid-policy": "The limits in ai.yaml can't be used, so the tutor answers nothing.",
  "hints-off": "The tutor gives no answers here.",
  "no-material": "Nothing the tutor may read here has any text, so there is nothing to answer from.",
  "depth-exceeded": "The model gave away more than you allow here, so the answer was stopped.",
  "citation-outside-material": "The model pointed at something that isn't in the course, so the answer was stopped.",
  "no-citation": "The model didn't say where in the course its answer comes from, so it was stopped.",
  "solution-disclosed": "The answer gave away part of a solution, so it was stopped.",
  "model-unavailable": "The model didn't answer.",
};

/** "llama3.2:3b (a80c4f17acd5)": the name, and enough of the digest to tell two versions apart. */
export const modelWords = (model: TutorModel): string => (model.digest === null ? model.name : `${model.name} (${model.digest.replace(/^sha256:/, "").slice(0, 12)})`);

export const TRIAL_WORDS = {
  heading: "Try the tutor",
  lead: "Ask what a student might ask here. It answers under the limits you saved, and keeps nothing unless you say what you think of it.",
  /** The limits are exact; the model that students get may word things differently. */
  model: "Students may get a different model, so the wording can differ. The limits won't.",
  noModel: "Choose an assistant in Settings to try the tutor. With a model on this computer, nothing leaves it.",
  building: "Building the course, so the tutor reads what students would",
  asking: "Asking the tutor",
  unread: "Studio couldn't read the course Tutors built. Try again in a moment.",
};
