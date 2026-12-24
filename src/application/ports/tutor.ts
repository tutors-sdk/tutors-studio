import type { TutorPolicy } from "../../domain/tutor-limits.ts";
import type { TutorCase, TutorMistake } from "../../domain/tutor-cases.ts";
import type { TutorReply } from "../../domain/tutor-trial.ts";

export interface TutorQuestion {
  question: string;
  /** Where the student is, as Tutors publishes it: "topic-01/lab-01", "" for the course. */
  path: string;
  /** The lab step they are on, by its published name. */
  step?: string;
  /** The course as Tutors built it: tutors.json, parsed. */
  course: unknown;
  policy: TutorPolicy;
}

/**
 * Driven port: the AI tutor students would meet, asked by a lecturer (ADR 0087). It applies the course's limits
 * exactly as the platform does, and keeps nothing. Not the lecturer's own assistant (AssistantPort, ADR 0005),
 * which helps build a course and never sees a student's question.
 */
export interface TutorPort {
  /** `local` is false when the question and the course leave this computer: that needs the course's opt-in first (ADR 0006). */
  capabilities(): { local: boolean; model: string | null };
  /** Why it can't be asked at all, in a lecturer's words, known before the course is built for it; null when it can. */
  problem(): Promise<string | null>;
  /** Throws AssistantUnavailable, in a lecturer's words, when the model can't answer. */
  ask(question: TutorQuestion): Promise<TutorReply>;
  /** Asks, and has the platform's own judges hold the reply to what the lecturer said of it (ADR 0088). */
  judge(question: TutorQuestion, expected: Pick<TutorCase, "expect" | "depth" | "from">): Promise<{ reply: TutorReply; mistakes: TutorMistake[] }>;
}
