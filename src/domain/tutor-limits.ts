/**
 * What a lecturer allows the AI tutor to do in one course (STU-0576 to STU-0584, ADR 0086): kept in ai.yaml
 * at the course root as a level, what happens to an answer, and narrower rules for topics, items and steps.
 * What the limits come to at one place is worked out by the platform, through TutorLimitsPort; here is only
 * what Studio writes, and the words it uses. Pure.
 */
import { BIN_FOLDER } from "./history.ts";
import type { FileOp } from "./plan.ts";

/** Where the limits are kept. */
export const TUTOR_FILE = "ai.yaml";

/** From nothing to the student reading the answer; narrowest first. */
export const TUTOR_HINTS = ["off", "reviewed", "direct"] as const;
export type TutorHints = (typeof TUTOR_HINTS)[number];

/** How much an answer may give away; narrowest first. */
export const TUTOR_DEPTHS = ["redirect", "hint", "explanation"] as const;
export type TutorDepth = (typeof TUTOR_DEPTHS)[number];

export interface TutorRule {
  /** The path in the published course: "topic-01/lab-01", or a lab step as "topic-01/lab-01/Setup". */
  where: string;
  hints?: TutorHints;
  depth?: TutorDepth;
  /** Studio doesn't offer this one, and keeps it as a lecturer wrote it. */
  memory?: string;
  /** Holds a solution: the tutor never reads it out or gives it away. */
  solution?: boolean;
}

export interface TutorPolicy {
  level: string;
  hints: TutorHints;
  depth?: TutorDepth;
  memory?: string;
  rules: TutorRule[];
}

/** What the limits come to at one place. */
export interface TutorLimit {
  hints: TutorHints;
  depth: TutorDepth;
  /** The rules that set it, nearest first; none when it is the course's own. */
  from: string[];
}

/** A level the platform has a policy for, and the most it lets the tutor give away. */
export interface TutorLevel {
  id: string;
  depth: TutorDepth;
}

/** What a lecturer asks for at one place; a field left out is as the place above has it. */
export interface TutorWish {
  hints?: TutorHints;
  depth?: TutorDepth;
  /** For a lab: the steps that hold a solution, by their files. */
  solutions?: readonly string[];
}

export const HINT_WORDS: Record<TutorHints, string> = {
  off: "No AI answers",
  reviewed: "You approve each answer first",
  direct: "Students see answers at once",
};
export const DEPTH_WORDS: Record<TutorDepth, string> = {
  redirect: "Only point to what to read again",
  hint: "Give a hint",
  explanation: "Explain the idea",
};
/** "first-year" as a lecturer reads it: "First year". */
export const levelWords = (id: string): string => (id.charAt(0).toUpperCase() + id.slice(1)).replaceAll("-", " ");

export const TUTOR_WORDS = {
  heading: "The AI tutor",
  lead: "Set what an AI tutor may do for students in this course. It answers only from the course, and says no when it can't.",
  notYet: "Tutors doesn't offer students a tutor yet. These limits are kept with your course for when it does.",
  none: "This course has no AI tutor.",
  limit: "Limit",
  same: "That is already what the tutor may do.",
  offFirst: "Turn the tutor on for the course first, on the course's home page.",
  level: (id: string) => `Studio doesn't know the level "${id}".`,
  wider: "Something above this place already allows the tutor less. Change that first.",
  noPlace: "Choose a topic, a lecture, a lab or another item in the course.",
  unreadable: (problem: string) => `Studio can't read ${TUTOR_FILE}: ${problem}`,
};

/** "You approve each answer first; give a hint at most". */
export const limitWords = (limit: Pick<TutorLimit, "hints" | "depth">): string =>
  limit.hints === "off" ? HINT_WORDS.off : `${HINT_WORDS[limit.hints]}; ${DEPTH_WORDS[limit.depth].toLowerCase()} at most`;

const HEADER = `# What the AI tutor may do in this course, kept by Tutors Studio. A rule can only allow less than what
# is above it. With no such file, a course has no tutor.
`;

const FIELDS = ["hints", "depth", "memory"] as const;

/** ai.yaml as Studio writes it: the course's own limits, then one rule for each place, in the course's order. */
export function tutorYaml(policy: TutorPolicy): string {
  const said = (from: TutorPolicy | TutorRule, indent: string) =>
    FIELDS.flatMap((field) => (from[field] === undefined ? [] : [`${indent}${field}: ${JSON.stringify(from[field])}\n`])).join("");
  const rules = [...policy.rules]
    .sort((a, b) => (a.where < b.where ? -1 : 1))
    .map((rule) => `  - where: ${JSON.stringify(rule.where)}\n${said(rule, "    ")}${rule.solution ? "    solution: true\n" : ""}`);
  return `${HEADER}level: ${JSON.stringify(policy.level)}\n${said(policy, "")}${rules.length === 0 ? "" : `rules:\n${rules.join("")}`}`;
}

/** Where Tutors publishes a file or folder: a lab's step 01.Setup.md is at "Setup" in its lab. */
export function publishedPath(path: string): string {
  const at = path.lastIndexOf("/") + 1;
  const step = /^\d{2}\.(.+)\.md$/.exec(path.slice(at));
  return step === null ? path : path.slice(0, at) + step[1];
}

const within = (path: string, parent: string) => path === parent || path.startsWith(`${parent}/`);
const rank = (values: readonly string[], value: string | undefined) => (value === undefined ? Infinity : values.indexOf(value));
const says = (rule: TutorRule) => FIELDS.some((field) => rule[field] !== undefined) || rule.solution === true;

/**
 * The policy with nothing in it that allows more than what is above it, which the platform would refuse:
 * a rule keeps what still narrows, and a rule left saying nothing goes.
 */
export function withoutWidening(policy: TutorPolicy, ceiling: TutorDepth): TutorPolicy {
  const depth = rank(TUTOR_DEPTHS, policy.depth) > rank(TUTOR_DEPTHS, ceiling) ? undefined : policy.depth;
  const kept: TutorRule[] = [];
  for (const rule of [...policy.rules].sort((a, b) => a.where.length - b.where.length)) {
    const above = kept.filter((other) => within(rule.where, other.where));
    const most = (values: readonly string[], field: "hints" | "depth", course: string) => Math.min(rank(values, course), ...above.map((other) => rank(values, other[field])));
    const { hints, depth: own, ...rest } = rule;
    const next: TutorRule = {
      ...rest,
      ...(hints !== undefined && rank(TUTOR_HINTS, hints) <= most(TUTOR_HINTS, "hints", policy.hints) ? { hints } : {}),
      ...(own !== undefined && rank(TUTOR_DEPTHS, own) <= most(TUTOR_DEPTHS, "depth", depth ?? ceiling) ? { depth: own } : {}),
    };
    if (says(next)) kept.push(next);
  }
  const { depth: _depth, ...rest } = policy;
  return { ...rest, ...(depth === undefined ? {} : { depth }), rules: kept };
}

/** The policy with one place's rule set to what the lecturer asked for; what Studio doesn't offer there is kept. */
export function withWish(policy: TutorPolicy, path: string, wish: TutorWish, steps: readonly string[]): TutorPolicy {
  const at = new Map(policy.rules.map((rule) => [rule.where, rule]));
  const set = (where: string, change: (rule: TutorRule) => TutorRule) => {
    const next = change(at.get(where) ?? { where });
    if (says(next)) at.set(where, next);
    else at.delete(where);
  };
  set(path, ({ hints: _hints, depth: _depth, ...rest }) => ({ ...rest, ...(wish.hints ? { hints: wish.hints } : {}), ...(wish.depth ? { depth: wish.depth } : {}) }));
  if (wish.solutions !== undefined) {
    const marked = new Set(wish.solutions);
    for (const step of steps) set(publishedPath(`${path}/${step}`), ({ solution: _solution, ...rest }) => ({ ...rest, ...(marked.has(step) ? { solution: true } : {}) }));
  }
  return { ...policy, rules: [...at.values()] };
}

/** Where a published path is after a plan's moves; null once it is in the bin. */
export function pathAfter(path: string, ops: readonly FileOp[]): string | null {
  let now = path;
  for (const op of ops) {
    if (op.op !== "move") continue;
    const from = publishedPath(op.from);
    if (!within(now, from)) continue;
    if (within(op.to, BIN_FOLDER)) return null;
    now = publishedPath(op.to) + now.slice(from.length);
  }
  return now;
}

/**
 * The rules after a plan's moves, so a limit stays on what it was set on (STU-0583): a renamed or moved
 * folder or step takes its rules with it, and one that goes to the bin leaves none.
 */
export const rulesAfter = (rules: readonly TutorRule[], ops: readonly FileOp[]): TutorRule[] =>
  rules.flatMap((rule) => {
    const where = pathAfter(rule.where, ops);
    return where === null ? [] : [{ ...rule, where }];
  });
