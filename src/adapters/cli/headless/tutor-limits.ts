import { HINT_WORDS, levelWords, limitWords, TUTOR_DEPTHS, TUTOR_HINTS, TUTOR_WORDS, type TutorDepth, type TutorHints, type TutorWish } from "../../../domain/tutor-limits.ts";
import type { ArrangePlan, AuthoringPort } from "../../../application/ports/authoring.ts";
import { stepsOf } from "../../../domain/lab-steps.ts";

type Print = (line: string) => void;

/** `level=first-year` pairs, split on `between`. */
const pairs = (words: string, between: RegExp): Record<string, string> =>
  Object.fromEntries(
    words
      .split(between)
      .filter((pair) => pair.includes("="))
      .map((pair) => [pair.slice(0, pair.indexOf("=")).trim(), pair.slice(pair.indexOf("=") + 1).trim()]),
  );

const oneOf = <T extends string>(values: readonly T[], value: string | undefined): T | undefined => values.find((known) => known === value);

/** What a wish says that isn't one of the words it can be: a slip must never read as "no limit". */
function slip(said: Record<string, string>): string | null {
  if (said.hints !== undefined && !oneOf(TUTOR_HINTS, said.hints)) return `hints is ${TUTOR_HINTS.join(", ")}, not "${said.hints}".`;
  if (said.depth !== undefined && !oneOf(TUTOR_DEPTHS, said.depth)) return `depth is ${TUTOR_DEPTHS.join(", ")}, not "${said.depth}".`;
  return null;
}

/**
 * `tutor`: what the AI tutor may do in the course, and each place that narrows it; `tutor "level=first-year|hints=reviewed"`
 * turns it on or changes it, and `tutor off` takes it away (STU-0576, STU-0577). `tutor-limit <item>` says what it
 * may do there and what set that; `tutor-limit <item> hints=off depth=redirect solutions=02.Answer.md,03.More.md` sets
 * it, and `none` takes it off (STU-0578 to STU-0582).
 */
export async function runTutorLimits(authoring: AuthoringPort, command: string, words: string, print: Print, apply: (planned: ArrangePlan) => Promise<number>): Promise<number> {
  const refuse = (words: string) => {
    print(words);
    return 1;
  };
  if (command === "tutor" && words === "off") return apply(await authoring.planTutor(null));
  if (command === "tutor" && words !== "") {
    const now = await authoring.tutor("");
    const said = pairs(words, /\|/);
    const wrong = slip(said);
    if (wrong) return refuse(wrong);
    const hints = oneOf(TUTOR_HINTS, said.hints) ?? (now?.state === "on" ? now.policy.hints : ("reviewed" satisfies TutorHints));
    return apply(await authoring.planTutor({ level: said.level ?? (now?.state === "on" ? now.policy.level : ""), hints }));
  }
  // An item's folder may have spaces in its name; a wish never does.
  const [, path = "", asked = ""] = /^(.*?)((?:\s+(?:none|(?:hints|depth|solutions)=\S*))*)$/.exec(command === "tutor" ? "" : words.trim()) ?? [];
  if (asked.trim() !== "") {
    const said = pairs(asked.trim(), /\s+/);
    const wrong = slip(said);
    if (wrong) return refuse(wrong);
    const wish: TutorWish = { hints: oneOf(TUTOR_HINTS, said.hints), depth: oneOf<TutorDepth>(TUTOR_DEPTHS, said.depth) };
    if (said.solutions !== undefined) wish.solutions = stepsOf(said.solutions.split(",")).map((step) => step.file);
    return apply(await authoring.planTutorLimit(path, wish));
  }
  const view = await authoring.tutor(path);
  if (view === null || view.state === "off") {
    print(TUTOR_WORDS.none);
    return 0;
  }
  if (view.state === "unreadable") return refuse(view.message);
  print(`${path === "" ? levelWords(view.policy.level) : path}: ${limitWords(view.limit)}${view.limit.from.length === 0 ? "" : ` (set at ${view.limit.from.join(", ")})`}`);
  if (path === "")
    for (const rule of view.policy.rules)
      print(`  ${rule.where}: ${[rule.hints && HINT_WORDS[rule.hints], rule.depth, rule.solution && "holds a solution"].filter(Boolean).join("; ")}`);
  for (const step of view.steps.filter((found) => found.solution)) print(`  ${step.title}: holds a solution`);
  return 0;
}
