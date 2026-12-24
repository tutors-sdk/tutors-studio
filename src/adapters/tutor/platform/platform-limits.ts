import { contract, CONTRACT_VERSION, LEVEL_POLICIES, toCoursePolicy } from "@tutors-ai/contract";
import { resolveBound, type PedagogicalPolicy, type PublishedPolicy } from "@tutors-ai/core";
import { load } from "js-yaml";
import type { TutorLimitsPort, TutorPolicyRead } from "../../../application/ports/tutor-limits.ts";
import type { TutorCase } from "../../../domain/tutor-cases.ts";
import { TUTOR_DEPTHS, type TutorPolicy } from "../../../domain/tutor-limits.ts";

const LEVELS = new Map(LEVEL_POLICIES.map((policy) => contract.Policy.parse(policy)).map(({ tools: _tools, ...policy }) => [policy.level, policy as PedagogicalPolicy]));

function read(yaml: string): TutorPolicyRead {
  try {
    const written = load(yaml);
    // The generator adds the contract's version when it publishes the file; a lecturer never writes it.
    const policy = toCoursePolicy(typeof written === "object" && written !== null ? { contract: CONTRACT_VERSION, ...written } : written);
    return { ok: true, policy: { ...policy, rules: policy.rules.map((rule) => ({ ...rule })) } };
  } catch (error) {
    const issues = (error as { issues?: readonly { path: string; message: string }[] }).issues;
    const first = issues?.[0];
    return { ok: false, problem: first === undefined ? (error as Error).message.split("\n")[0] : [first.path, first.message].filter((part) => part !== "").join(": ") };
  }
}

const isText = (value: unknown): value is string => typeof value === "string";

/** Why one entry isn't a case, or null when it is. */
function wrongIn(entry: unknown): string | null {
  if (typeof entry !== "object" || entry === null) return "each case needs a where, a question and an expect";
  const { where, question, expect, depth, from } = entry as Record<string, unknown>;
  if (!isText(where)) return "where is the place in the course, as text";
  if (!isText(question) || question.trim() === "") return "question is what the student asks, as text";
  if (expect !== "answer" && expect !== "refusal") return "expect is answer or refusal";
  if (depth !== undefined && !(TUTOR_DEPTHS as readonly unknown[]).includes(depth)) return `depth is ${TUTOR_DEPTHS.join(", ")}`;
  if (from !== undefined && !(Array.isArray(from) && from.every(isText))) return "from is a list of places in the course";
  return null;
}

function readCases(yaml: string): ReturnType<TutorLimitsPort["readCases"]> {
  let cases: unknown;
  try {
    cases = (load(yaml) as { cases?: unknown } | null | undefined)?.cases;
  } catch (error) {
    return { ok: false, problem: (error as Error).message.split("\n")[0] };
  }
  if (!Array.isArray(cases)) return { ok: false, problem: "it needs a list called cases" };
  for (const [at, entry] of cases.entries()) {
    const wrong = wrongIn(entry);
    if (wrong !== null) return { ok: false, problem: `cases.${at}: ${wrong}` };
  }
  return { ok: true, cases: cases as TutorCase[] };
}

/** The platform's own rules over a course's limits: the same `resolveBound` its server runs (ADR 0086). */
export const platformLimits: TutorLimitsPort = {
  levels: () => [...LEVELS.values()].map(({ level, maxDepth }) => ({ id: level, depth: maxDepth })),
  read,
  readCases,
  at(policy: TutorPolicy, path: string) {
    const course = { ...(policy as PublishedPolicy), version: "draft" };
    const resolved = resolveBound({ level: LEVELS.get(policy.level) ?? null, course, place: { route: `/topic/course/${path}` } });
    if (resolved.kind === "bound") return { ok: true, limit: { hints: resolved.bound.hints, depth: resolved.bound.maxDepth, from: [...resolved.bound.rules] } };
    if (resolved.reason === "hints-off") return { ok: true, limit: { hints: "off", depth: resolved.record.maxDepth, from: [...resolved.record.rules] } };
    return { ok: false, where: resolved.reason === "invalid-policy" ? resolved.where : "" };
  },
};
