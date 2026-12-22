import type { FileSystemPort } from "../../../application/ports/file-system.ts";
import { applyPlan } from "../../../application/use-cases/apply-plan.ts";
import type { TutorsCardUseCases } from "../../../application/use-cases/tutors-cards.ts";
import { CARD_SIZES, cardCounts, cardCountsLine, cardIndex, cardLine, cardsCount, findCards, picksAddedLine, type CardEntry, type CardSize } from "../../../domain/tutors-cards.ts";

const cardsUsage =
  'Usage: headless cards [--from <file or https address>] [--content <folder>] [--find "<words>" [--size course|topic|item|step] [--add <course folder> <topic folder>]] [--into <course folder> --pick "<words>" <topic folder> ...]';

type Deps = { cards: TutorsCardUseCases; course: (folder: string) => FileSystemPort };

/** One card's content copied into a topic and saved (STU-0516), as Add to this topic does; what it says, and whether it went in. */
async function addOne(deps: Deps, course: FileSystemPort, topic: string, entry: CardEntry, print: (line: string) => void): Promise<boolean> {
  const planned = await deps.cards.plan(course, topic, entry);
  if (!planned.ok) {
    print(planned.problem);
    return false;
  }
  print(`Plan: ${planned.plan.summary} as ${planned.folder}.`);
  const applied = await applyPlan(course, planned.plan);
  if (!applied.ok) {
    print(`Nothing was added: ${applied.blockedBy} (${applied.reason})`);
    return false;
  }
  print(`Copied ${entry.card.title} into ${topic}.`);
  // A file the course's site no longer has is left out and named (STU-0518).
  if (planned.missing.length > 0)
    print(
      `Studio couldn't download ${planned.missing.length === 1 ? "this file" : "these files"}, so the copy is without ${planned.missing.length === 1 ? "it" : "them"}: ${planned.missing.join(", ")}.`,
    );
  return true;
}

/**
 * `headless cards`: the Tutors cards Studio carries (ADR 0080, ADR 0081). With nothing else, how many cards of each
 * size it holds and when they were harvested; with --find, the cards named by the words (STU-0501), only those of one
 * --size when given (STU-0510), each with its page on Tutors; with --add, the first card found copied into a topic of a
 * course and saved, as Add to this topic does (STU-0516); with --into and one --pick per card, each card picked
 * copied into the topic it is going to, as Add the picked cards does (STU-0515). Returns 0 when it found (and added).
 */
export async function runCards(deps: Deps, args: readonly string[], print: (line: string) => void): Promise<number> {
  const find = args.indexOf("--find");
  const add = args.indexOf("--add");
  const into = args.indexOf("--into");
  const typed = find < 0 ? null : args[find + 1];
  const [courseFolder, topic] = add < 0 ? [] : [args[add + 1], args[add + 2]];
  const sizeAt = args.indexOf("--size");
  const size = sizeAt < 0 ? null : (CARD_SIZES.find((s) => s.size === args[sizeAt + 1])?.size ?? undefined);
  const picks = args.flatMap((arg, at) => (arg === "--pick" ? [{ words: args[at + 1], topic: args[at + 2] }] : []));
  if (
    typed === undefined ||
    size === undefined ||
    (add >= 0 && (typed === null || courseFolder === undefined || topic === undefined)) ||
    (into >= 0 && (args[into + 1] === undefined || picks.length === 0 || picks.some((pick) => pick.words === undefined || pick.topic === undefined)))
  ) {
    print(cardsUsage);
    return 1;
  }
  const read = await deps.cards.read();
  if (!read.ok) {
    print(read.problem);
    return 1;
  }
  const index = cardIndex(read.cards);
  if (into >= 0) {
    const course = deps.course(args[into + 1]);
    const added: { title: string }[] = [];
    // In the course's order, as Add the picked cards goes (STU-0515): topic folders sort as the course does.
    const inOrder = [...picks].sort((a, b) => a.topic!.localeCompare(b.topic!, "en", { numeric: true }));
    for (const pick of inOrder) {
      const entry = findCards(index, pick.words!, 1, size as CardSize | null)[0];
      if (entry === undefined) {
        print(cardsCount(0, pick.words!));
        return 1;
      }
      if (!(await addOne(deps, course, pick.topic!, entry, print))) return 1;
      added.push({ title: pick.topic! });
    }
    print(
      picksAddedLine(
        args[into + 1]
          .replace(/[\\/]+$/, "")
          .split(/[\\/]/)
          .at(-1) ?? "",
        added,
      ),
    );
    return 0;
  }
  if (typed === null) {
    print(`${cardCountsLine(cardCounts(index))}, harvested ${read.cards.harvestedAt.slice(0, 10)} from catalogue.tutors.dev.`);
    return read.cards.courses.length === 0 ? 1 : 0;
  }
  const found = findCards(index, typed, undefined, size as CardSize | null);
  for (const entry of found) print(`${cardLine(entry)} (${entry.card.link})`);
  print(cardsCount(found.length, typed));
  if (found.length === 0) return 1;
  if (add < 0) return 0;
  return (await addOne(deps, deps.course(courseFolder!), topic!, found[0], print)) ? 0 : 1;
}
