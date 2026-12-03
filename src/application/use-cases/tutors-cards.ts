import { findFolder } from "../../domain/arrange.ts";
import { plainFolder, plainKind } from "../../domain/plain-names.ts";
import type { FileOp, Plan } from "../../domain/plan.ts";
import { cardLinkFiles, readTutorsCards, type CardEntry, type CardsRead } from "../../domain/tutors-cards.ts";
import type { CourseRulesPort } from "../ports/course-rules.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import type { TutorsCardsPort } from "../ports/tutors-cards.ts";

export type CardPlan = { ok: true; plan: Plan; folder: string } | { ok: false; problem: string };

const joined = (folder: string, name: string) => (folder === "" ? name : `${folder}/${name}`);

/**
 * Tutors cards (ADR 0080): the harvest read once per run of Studio and kept, and a card put into a topic of a
 * course as a link (STU-0502), through a plan the caller applies.
 */
export function tutorsCardUseCases(deps: { cards: TutorsCardsPort; rules: CourseRulesPort; newId: () => string }) {
  let kept: Promise<CardsRead> | null = null;

  return {
    /** The cards, read the first time they are wanted; unreachable is said, and asked again next time (STU-0504). */
    read(): Promise<CardsRead> {
      kept ??= deps.cards.read().then(
        (json) => readTutorsCards(json),
        (error: unknown) => ({ ok: false as const, problem: error instanceof Error ? error.message : String(error) }),
      );
      const reading = kept;
      void reading.then((read) => {
        if (!read.ok && kept === reading) kept = null;
      });
      return reading;
    },

    /** The plan that adds a card to a topic of the course as a link (STU-0502): a web item, numbered as Tutors reads it. */
    async plan(course: FileSystemPort, topic: string, entry: CardEntry): Promise<CardPlan> {
      const folder = findFolder(await deps.rules.buildTree(course), topic);
      if (folder === undefined || folder.kind !== "topic") return { ok: false, problem: "A Tutors card goes in a topic. Open the topic and add it there." };
      const link = plainKind("Link")!;
      const name = plainFolder(
        link,
        entry.card.title,
        (await course.list(topic)).map((e) => e.name),
      );
      const at = joined(topic, name);
      const ops: FileOp[] = cardLinkFiles(entry).map((file) => ({ op: "write", path: joined(at, file.path), content: new TextEncoder().encode(file.content) }));
      return { ok: true, folder: at, plan: { id: deps.newId(), summary: `Add a link to "${entry.card.title}" on Tutors as ${at}`, ops } };
    },
  };
}

export type TutorsCardUseCases = ReturnType<typeof tutorsCardUseCases>;
