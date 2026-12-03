import { findFolder } from "../../domain/arrange.ts";
import type { Plan } from "../../domain/plan.ts";
import { cardCopy, readCardContent, readTutorsCards, type CardContent, type CardEntry, type CardsRead } from "../../domain/tutors-cards.ts";
import type { CourseRulesPort } from "../ports/course-rules.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import type { LibraryPort } from "../ports/library.ts";
import type { TutorsCardsPort } from "../ports/tutors-cards.ts";
import type { TutorsContentPort } from "../ports/tutors-content.ts";
import { planBorrow } from "./borrow.ts";

/** A card's content as a plan: the files it writes, the folder it lands in, and the files that couldn't be downloaded. */
export type CardPlan = { ok: true; plan: Plan; folder: string; missing: string[] } | { ok: false; problem: string };

/** The library name a card's course is copied from, as the Borrowed material page credits it. */
const TUTORS = "Tutors";

/**
 * Tutors cards (ADR 0080, ADR 0081): the harvest read once per run of Studio and kept, and a card's content copied
 * into a topic of a course (STU-0516): its writing from what Studio carries, its pictures, PDFs and archives
 * downloaded from its course's site (STU-0517), as the plan library picks make (ADR 0070), so the course gets its
 * own copy and the Borrowed material page says where it came from.
 */
export function tutorsCardUseCases(deps: { cards: TutorsCardsPort; content: TutorsContentPort; rules: CourseRulesPort; newId: () => string; today: () => string }) {
  let kept: Promise<CardsRead> | null = null;
  const contents = new Map<string, Promise<CardContent>>();

  async function contentOf(course: string): Promise<CardContent> {
    if (!contents.has(course))
      contents.set(
        course,
        deps.content.writing(course).then((json) => {
          const read = readCardContent(json);
          if (!read.ok) throw new Error(read.problem);
          return read.content;
        }),
      );
    const got = contents.get(course)!;
    got.catch(() => contents.delete(course));
    return got;
  }

  return {
    /** The cards, read the first time they are wanted; unreadable is said, and asked again next time (STU-0504). */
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

    /**
     * The plan that copies a card's content into a topic of the course (STU-0516): a topic's talks, labs and notes join
     * the topic; a talk, lab or note goes in under the next free number of its kind; a lab step as a lab of its own.
     * A file that can't be downloaded is left out and named (STU-0518). Reads the course; writes nothing.
     */
    async plan(course: FileSystemPort, topic: string, entry: CardEntry): Promise<CardPlan> {
      const folder = findFolder(await deps.rules.buildTree(course), topic);
      if (folder === undefined || folder.kind !== "topic") return { ok: false, problem: "A Tutors card goes in a topic. Open the topic and add it there." };
      let content: CardContent;
      try {
        content = await contentOf(entry.course.id);
      } catch (error) {
        return { ok: false, problem: `Studio doesn't carry the content of ${entry.course.title}: ${error instanceof Error ? error.message : String(error)}` };
      }
      const copy = cardCopy(content, entry);
      if (copy === null) return { ok: false, problem: `${entry.card.title} is a whole course. Pick its topics, talks or labs instead.` };
      if (Object.keys(copy.files).length === 0 && copy.assets.length === 0) return { ok: false, problem: `Studio has none of ${entry.card.title}'s content to copy.` };

      const encoder = new TextEncoder();
      const bytes = new Map<string, Uint8Array>(Object.entries(copy.files).map(([path, text]) => [path, encoder.encode(text)]));
      const missing: string[] = [];
      for (const path of copy.assets) {
        const address = `${content.origin}/${[...copy.from.split("/"), ...path.split("/")].map(encodeURIComponent).join("/")}`;
        try {
          bytes.set(path, await deps.content.download(address));
        } catch {
          missing.push(path);
        }
      }

      const planned = await planBorrow({ library: libraryOf(entry.course.id, copy.folder, bytes), newId: deps.newId, today: deps.today }, course, [
        { course: { library: TUTORS, path: entry.course.id, title: entry.course.title }, item: { path: copy.folder, kind: copy.kind, title: copy.title }, into: topic },
      ]);
      if (!planned.ok) return { ok: false, problem: planned.problems.join(" ") };
      const written = planned.plan.ops.flatMap((op) => ("path" in op ? [op.path] : []));
      const landed =
        written
          .find((path) => path.startsWith(`${topic}/`))
          ?.slice(topic.length + 1)
          .split("/")[0] ?? "";
      // A topic's talks, labs and notes join the topic, so the topic is where it landed; anything else is a folder of its own.
      return { ok: true, plan: planned.plan, folder: copy.kind === "topic" || landed === "" ? topic : `${topic}/${landed}`, missing };
    },
  };
}

/** The card's files as a library holding one course with one folder, which the plan for library picks reads. */
function libraryOf(course: string, folder: string, files: ReadonlyMap<string, Uint8Array>): LibraryPort {
  const root = `${course}/${folder}`;
  const inside = (dir: string) => (dir === root ? "" : dir.startsWith(`${root}/`) ? dir.slice(root.length + 1) : null);
  return {
    async list(_library, dir) {
      const at = inside(dir);
      if (at === null) return [];
      const names = new Map<string, "file" | "dir">();
      for (const path of files.keys()) {
        if (at !== "" && !path.startsWith(`${at}/`)) continue;
        const [first, ...rest] = (at === "" ? path : path.slice(at.length + 1)).split("/");
        names.set(first, rest.length > 0 ? "dir" : "file");
      }
      return [...names].map(([name, kind]) => ({ name, kind }));
    },
    async read(_library, path) {
      const at = inside(path);
      const got = at === null ? undefined : files.get(at);
      if (got === undefined) throw new Error(`No ${path} in the card's content`);
      return got;
    },
  };
}

export type TutorsCardUseCases = ReturnType<typeof tutorsCardUseCases>;
