import { AssistantUnavailable } from "../../../application/ports/assistant.ts";
import type { TutorPort } from "../../../application/ports/tutor.ts";
import { TRIAL_WORDS } from "../../../domain/tutor-trial.ts";

/** No model: the tutor can't be tried, and everything else in Studio works (ADR 0005). */
export const noTutor: TutorPort = {
  capabilities: () => ({ local: true, model: null }),
  problem: async () => TRIAL_WORDS.noModel,
  ask: () => Promise.reject(new AssistantUnavailable(TRIAL_WORDS.noModel)),
  judge: () => Promise.reject(new AssistantUnavailable(TRIAL_WORDS.noModel)),
};
