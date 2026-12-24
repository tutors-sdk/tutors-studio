import type { TutorCase } from "../../domain/tutor-cases.ts";
import type { TutorLevel, TutorLimit, TutorPolicy } from "../../domain/tutor-limits.ts";

/** ai.yaml as the platform reads it: the policy, or the first thing it can't take, in its own words. */
export type TutorPolicyRead = { ok: true; policy: TutorPolicy } | { ok: false; problem: string };

/**
 * Driven port: what the AI platform makes of a course's limits (ADR 0086). Studio writes ai.yaml; the platform
 * says whether it can be read and what it allows at one place, exactly as a server beside the reader would.
 * It asks no model and sends nothing.
 */
export interface TutorLimitsPort {
  /** The levels a course can name. */
  levels(): readonly TutorLevel[];
  read(yaml: string): TutorPolicyRead;
  /** ai-golden.yaml's cases, or the first thing in it that isn't one (ADR 0088). */
  readCases(yaml: string): { ok: true; cases: TutorCase[] } | { ok: false; problem: string };
  /** The limit at a published path ("" for the course), or the rule there that allows more than what is above it. */
  at(policy: TutorPolicy, path: string): { ok: true; limit: TutorLimit } | { ok: false; where: string };
}
