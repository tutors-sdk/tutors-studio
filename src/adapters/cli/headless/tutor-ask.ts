import { limitWords, TUTOR_WORDS } from "../../../domain/tutor-limits.ts";
import { modelWords, REFUSAL_WORDS } from "../../../domain/tutor-trial.ts";
import type { AuthoringPort } from "../../../application/ports/authoring.ts";

/**
 * `tutor ask <item> "<question>"`: what the AI tutor says to a student there, under the course's limits, and what it
 * relied on (STU-0586 to STU-0593). `<item>` may end in a lab step's file, and "" is the course. The exit code is 1
 * when it couldn't be asked; a refusal is an answer.
 */
export async function runTutorAsk(authoring: AuthoringPort, item: string, question: string, print: (line: string) => void): Promise<number> {
  const at = item.lastIndexOf("/");
  const step = /^\d{2}\..+\.md$/.test(item.slice(at + 1)) ? item.slice(at + 1) : null;
  const trial = await authoring.askTutor(step === null ? item : item.slice(0, Math.max(at, 0)), step, question, (doing) => print(`${doing}...`));
  if (!trial.ok) {
    print(trial.reason);
    if (trial.detail !== "") print(trial.detail);
    return 1;
  }
  const { reply } = trial;
  if (reply.kind === "refused") print(`No answer. ${REFUSAL_WORDS[reply.reason]}`);
  else {
    print(`${reply.text}${reply.cut ? "..." : ""}`);
    print(`From: ${reply.sources.join(", ")}`);
  }
  if (reply.limit) print(`${TUTOR_WORDS.limit}: ${limitWords(reply.limit)}${reply.limit.from.length === 0 ? "" : ` (set at ${reply.limit.from.join(", ")})`}`);
  if (reply.model) print(`Model: ${modelWords(reply.model)}`);
  return 0;
}
