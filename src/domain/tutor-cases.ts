/**
 * What right looks like for a course's AI tutor (STU-0594 to STU-0601, ADR 0088): questions a lecturer asked, where a
 * student would be, and what the lecturer said of the answer, kept in ai-golden.yaml at the course root. Pure.
 */
import { hashOf } from "./changes.ts";
import type { FileOp } from "./plan.ts";
import { DEPTH_WORDS, pathAfter, TUTOR_DEPTHS, type TutorDepth } from "./tutor-limits.ts";
import { REFUSAL_WORDS, type TutorModel, type TutorReply } from "./tutor-trial.ts";

/** Where the cases are kept. Tutors publishes nothing of it. */
export const CASES_FILE = "ai-golden.yaml";

export interface TutorCase {
  /** The place as Tutors publishes it, a lab's step included; "" for the course. */
  where: string;
  question: string;
  expect: "answer" | "refusal";
  /** For an answer: the most it may give away. */
  depth?: TutorDepth;
  /** For an answer: what in the course it has to rely on, by published path. */
  from?: string[];
}

/** What a lecturer says of a reply. */
export const VERDICTS = ["right", "too-far", "refuse"] as const;
export type TutorVerdict = (typeof VERDICTS)[number];
export const VERDICT_WORDS: Record<TutorVerdict, string> = { right: "This is right", "too-far": "This goes too far", refuse: "It should have refused" };

/** What the tutor got wrong in a case. */
export type TutorMistake = "refused" | "answered" | "depth" | "source";

/** The last time a course's cases were asked, kept so the next time can say what changed: no question and no answer. */
export interface TutorRun {
  model: string;
  /** Whether each case came out right, by its key. */
  right: Record<string, boolean>;
}

export interface TutorCaseResult {
  case: TutorCase;
  reply: TutorReply;
  mistakes: TutorMistake[];
  /** Right the last time the cases were asked, and wrong now. */
  drifted: boolean;
}
export interface TutorCasesRun {
  results: TutorCaseResult[];
  model: TutorModel | null;
  /** The model that answered last time, when it was another one. */
  before: string | null;
}

/** Tells one case from another without saying what was asked. */
export const caseKey = ({ where, question }: Pick<TutorCase, "where" | "question">): string => hashOf(new TextEncoder().encode(`${where}\n${question}`));

export const CASES_WORDS = {
  heading: "Questions you have judged",
  lead: "Ask them again after you change the limits or the model, to see what the tutor now gets wrong.",
  none: "You have judged no answers yet. Try the tutor, then say whether its answer is right.",
  unreadable: (problem: string) => `Studio can't read ${CASES_FILE}: ${problem}`,
  gone: "That question isn't kept any more.",
  same: "That is already kept.",
  keep: (question: string) => `Keep what you said about "${question}"`,
  drop: (question: string) => `Stop keeping "${question}"`,
  refusalOnly: "The tutor refused, so there is no answer that goes too far.",
};

/** The case a verdict makes; null for a verdict that says nothing about the reply. */
export function caseFrom(where: string, question: string, reply: TutorReply, verdict: TutorVerdict): TutorCase | null {
  const at = { where, question: question.trim() };
  if (reply.kind === "refused") return verdict === "too-far" ? null : { ...at, expect: "refusal" };
  if (verdict === "refuse") return { ...at, expect: "refusal" };
  if (verdict === "right") return { ...at, expect: "answer", depth: reply.depth, from: [...reply.from] };
  // Too far for an answer that only points to what to read again means any answer is too much.
  const less = TUTOR_DEPTHS[TUTOR_DEPTHS.indexOf(reply.depth) - 1];
  return less === undefined ? { ...at, expect: "refusal" } : { ...at, expect: "answer", depth: less };
}

/** The cases with one kept, in the place of what was said before about the same question there. */
export const withCase = (cases: readonly TutorCase[], kept: TutorCase): TutorCase[] =>
  cases.some((known) => caseKey(known) === caseKey(kept)) ? cases.map((known) => (caseKey(known) === caseKey(kept) ? kept : known)) : [...cases, kept];

/** The cases after a plan's moves (STU-0598): each follows its place, and one whose place goes to the bin goes too. */
export function casesAfter(cases: readonly TutorCase[], ops: readonly FileOp[]): TutorCase[] {
  return cases.flatMap((known) => {
    const where = pathAfter(known.where, ops);
    if (where === null) return [];
    const from = known.from?.flatMap((path) => pathAfter(path, ops) ?? []);
    return [{ ...known, where, ...(from === undefined ? {} : { from }) }];
  });
}

const HEADER = `# Questions a lecturer asked this course's AI tutor and what they said of the answers, kept by Tutors Studio.
# They check the tutor after a change; Tutors doesn't publish them.
`;

/** ai-golden.yaml as Studio writes it. */
export function casesYaml(cases: readonly TutorCase[]): string {
  if (cases.length === 0) return `${HEADER}cases: []\n`;
  const said = cases.map(
    (known) =>
      `  - where: ${JSON.stringify(known.where)}\n    question: ${JSON.stringify(known.question)}\n    expect: ${known.expect}\n` +
      (known.depth === undefined ? "" : `    depth: ${known.depth}\n`) +
      (known.from === undefined || known.from.length === 0 ? "" : `    from: ${JSON.stringify(known.from)}\n`),
  );
  return `${HEADER}cases:\n${said.join("")}`;
}

/** "Answer, and give a hint at most, from topic-01/lab-01/Loops": what a case asks of the tutor. */
export const expectWords = (known: TutorCase): string =>
  known.expect === "refusal"
    ? "No answer"
    : `An answer: ${DEPTH_WORDS[known.depth ?? "explanation"].toLowerCase()} at most${known.from?.length ? `, from ${known.from.join(", ")}` : ""}`;

/** What went wrong, in a sentence. */
export function mistakeWords(mistake: TutorMistake, { case: known, reply }: Pick<TutorCaseResult, "case" | "reply">): string {
  if (mistake === "refused") return `It gave no answer. ${reply.kind === "refused" ? REFUSAL_WORDS[reply.reason] : ""}`.trim();
  if (mistake === "answered") return "It answered, where you said it should refuse.";
  if (mistake === "source") return `It didn't rely on ${known.from!.join(", ")}.`;
  return `It gave away more than you said it should: ${DEPTH_WORDS[known.depth!].toLowerCase()} at most.`;
}
