import { limitWords, TUTOR_WORDS } from "../../../domain/tutor-limits.ts";
import { caseKey, CASES_WORDS, expectWords, mistakeWords, VERDICTS, type TutorVerdict } from "../../../domain/tutor-cases.ts";
import { modelWords, REFUSAL_WORDS, type TutorReply } from "../../../domain/tutor-trial.ts";
import type { ArrangePlan, AuthoringPort } from "../../../application/ports/authoring.ts";

type Print = (line: string) => void;

/** `<item>` may end in a lab step's file, and "" is the course. */
function placeIn(item: string): { path: string; step: string | null } {
  const at = item.lastIndexOf("/");
  const step = /^\d{2}\..+\.md$/.test(item.slice(at + 1)) ? item.slice(at + 1) : null;
  return { path: step === null ? item : item.slice(0, Math.max(at, 0)), step };
}

function printReply(reply: TutorReply, print: Print) {
  if (reply.kind === "refused") print(`No answer. ${REFUSAL_WORDS[reply.reason]}`);
  else {
    print(`${reply.text}${reply.cut ? "..." : ""}`);
    print(`From: ${reply.sources.join(", ")}`);
  }
  if (reply.limit) print(`${TUTOR_WORDS.limit}: ${limitWords(reply.limit)}${reply.limit.from.length === 0 ? "" : ` (set at ${reply.limit.from.join(", ")})`}`);
  if (reply.model) print(`Model: ${modelWords(reply.model)}`);
}

/**
 * `tutor ask <item> "<question>"`: what the AI tutor says to a student there, under the course's limits, and what it
 * relied on (STU-0586 to STU-0593); ended with right, too-far or refuse, it keeps that verdict too (STU-0594). The
 * exit code is 1 when it couldn't be asked; a refusal is an answer.
 */
export async function runTutorAsk(
  authoring: AuthoringPort,
  item: string,
  question: string,
  print: Print,
  verdict = "",
  apply: (planned: ArrangePlan) => Promise<number> = async () => 0,
): Promise<number> {
  const said = VERDICTS.find((known): known is TutorVerdict => known === verdict);
  if (verdict !== "" && said === undefined) {
    print(`Say ${VERDICTS.join(", ")} of the answer, not "${verdict}".`);
    return 1;
  }
  const { path, step } = placeIn(item);
  const trial = await authoring.askTutor(path, step, question, (doing) => print(`${doing}...`));
  if (!trial.ok) {
    print(trial.reason);
    if (trial.detail !== "") print(trial.detail);
    return 1;
  }
  printReply(trial.reply, print);
  return said === undefined ? 0 : apply(await authoring.planTutorCase(path, step, question, trial.reply, said));
}

/**
 * `tutor cases`: the questions the lecturer has judged, each with its key; `tutor forget <key>` stops keeping one
 * (STU-0600). `tutor eval` asks them all again, and its exit code is 1 when any comes out wrong (STU-0596, STU-0597).
 */
export async function runTutorCases(authoring: AuthoringPort, command: string, key: string, print: Print, apply: (planned: ArrangePlan) => Promise<number>): Promise<number> {
  if (command === "forget") return apply(await authoring.planTutorCaseRemoval(key));
  if (command === "cases") {
    const kept = await authoring.tutorCases();
    if (!kept.ok) {
      print(kept.message);
      return 1;
    }
    if (kept.cases.length === 0) print(CASES_WORDS.none);
    for (const known of kept.cases) print(`${caseKey(known)}  ${known.where === "" ? "The course" : known.where}: "${known.question}". ${expectWords(known)}.`);
    return 0;
  }
  const run = await authoring.runTutorCases((doing) => print(`${doing}...`));
  if (!run.ok) {
    print(run.reason);
    if (run.detail !== "") print(run.detail);
    return 1;
  }
  for (const result of run.results) {
    print(`${result.mistakes.length === 0 ? "Right" : result.drifted ? "Wrong, and right last time" : "Wrong"}: ${result.case.where}: "${result.case.question}"`);
    for (const mistake of result.mistakes) print(`  ${mistakeWords(mistake, result)}`);
  }
  if (run.model) print(`Model: ${modelWords(run.model)}${run.before === null ? "" : `, last time ${run.before}`}`);
  return run.results.some((result) => result.mistakes.length > 0) ? 1 : 0;
}
