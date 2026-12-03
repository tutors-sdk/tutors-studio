import type { FileSystemPort } from "../../../application/ports/file-system.ts";
import { applyPlan } from "../../../application/use-cases/apply-plan.ts";
import type { TutorsCardUseCases } from "../../../application/use-cases/tutors-cards.ts";
import { CARD_SIZES, cardCounts, cardCountsLine, cardIndex, cardLine, cardsCount, findCards, type CardSize } from "../../../domain/tutors-cards.ts";

const cardsUsage = 'Usage: headless cards [--from <file or https address>] [--find "<words>" [--size course|topic|item|step] [--add <course folder> <topic folder>]]';

/**
 * `headless cards`: the Tutors cards harvest (ADR 0080). With nothing else, how many cards of each size it holds
 * and when it was harvested; with --find, the cards named by the words (STU-0501), only those of one --size when
 * given (STU-0510), each with its link and nothing more; with --add, the first card found put into a topic of a course as a link and
 * saved, as Add to this topic does (STU-0502). Returns 0 when it found (and added) a card.
 */
export async function runCards(
  deps: { cards: TutorsCardUseCases; course: (folder: string) => FileSystemPort },
  args: readonly string[],
  print: (line: string) => void,
): Promise<number> {
  const find = args.indexOf("--find");
  const add = args.indexOf("--add");
  const typed = find < 0 ? null : args[find + 1];
  const [courseFolder, topic] = add < 0 ? [] : [args[add + 1], args[add + 2]];
  const sizeAt = args.indexOf("--size");
  const size = sizeAt < 0 ? null : (CARD_SIZES.find((s) => s.size === args[sizeAt + 1])?.size ?? undefined);
  if (typed === undefined || size === undefined || (add >= 0 && (typed === null || courseFolder === undefined || topic === undefined))) {
    print(cardsUsage);
    return 1;
  }
  const read = await deps.cards.read();
  if (!read.ok) {
    print(read.problem);
    return 1;
  }
  const index = cardIndex(read.cards);
  if (typed === null) {
    print(`${cardCountsLine(cardCounts(index))}, harvested ${read.cards.harvestedAt.slice(0, 10)} from catalogue.tutors.dev.`);
    return read.cards.courses.length === 0 ? 1 : 0;
  }
  const found = findCards(index, typed, undefined, size as CardSize | null);
  for (const entry of found) print(`${cardLine(entry)} (${entry.card.link})`);
  print(cardsCount(found.length, typed));
  if (found.length === 0) return 1;
  if (add < 0) return 0;
  const course = deps.course(courseFolder!);
  const planned = await deps.cards.plan(course, topic!, found[0]);
  if (!planned.ok) {
    print(planned.problem);
    return 1;
  }
  print(`Plan: ${planned.plan.summary}.`);
  const applied = await applyPlan(course, planned.plan);
  if (!applied.ok) {
    print(`Nothing was added: ${applied.blockedBy} (${applied.reason})`);
    return 1;
  }
  print(`Added a link to ${found[0].card.title} in ${topic}. Studio copied the card's title and summary, and nothing else of the course.`);
  return 0;
}
