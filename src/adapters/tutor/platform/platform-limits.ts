import { contract, CONTRACT_VERSION, LEVEL_POLICIES, toCoursePolicy } from "@tutors-ai/contract";
import { resolveBound, type PedagogicalPolicy, type PublishedPolicy } from "@tutors-ai/core";
import { load } from "js-yaml";
import type { TutorLimitsPort, TutorPolicyRead } from "../../../application/ports/tutor-limits.ts";
import type { TutorPolicy } from "../../../domain/tutor-limits.ts";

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

/** The platform's own rules over a course's limits: the same `resolveBound` its server runs (ADR 0086). */
export const platformLimits: TutorLimitsPort = {
  levels: () => [...LEVELS.values()].map(({ level, maxDepth }) => ({ id: level, depth: maxDepth })),
  read,
  at(policy: TutorPolicy, path: string) {
    const course = { ...(policy as PublishedPolicy), version: "draft" };
    const resolved = resolveBound({ level: LEVELS.get(policy.level) ?? null, course, place: { route: `/topic/course/${path}` } });
    if (resolved.kind === "bound") return { ok: true, limit: { hints: resolved.bound.hints, depth: resolved.bound.maxDepth, from: [...resolved.bound.rules] } };
    if (resolved.reason === "hints-off") return { ok: true, limit: { hints: "off", depth: resolved.record.maxDepth, from: [...resolved.record.rules] } };
    return { ok: false, where: resolved.reason === "invalid-policy" ? resolved.where : "" };
  },
};
