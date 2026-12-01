import { findFolder } from "../../domain/arrange.ts";
import { isCardKind, NOTE_HOLDERS, noteFromRest, readCard, writeCard, type CardPage } from "../../domain/card-page.ts";
import type { CourseFolder } from "../../domain/course-map.ts";
import { nextItemFolder } from "../../domain/material.ts";
import type { FileOp } from "../../domain/plan.ts";
import type { OpenedPage, PagePlan } from "../ports/authoring.ts";
import type { CourseRulesPort } from "../ports/course-rules.ts";
import type { FileSystemPort } from "../ports/file-system.ts";

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const encode = (text: string) => new TextEncoder().encode(text);
const joined = (folder: string, name: string) => (folder === "" ? name : `${folder}/${name}`);
const folderOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/**
 * Card pages (STU-0470 to STU-0474): the .md files Tutors reads only for a card's title and summary. Read from
 * the course as Tutors reads it, and saved only through a plan the lecturer accepts.
 */
export function cardUseCases(deps: { fs: FileSystemPort; rules: CourseRulesPort; newId: () => string }) {
  const { fs, rules } = deps;

  /** The folder whose card this page is, or undefined when students read the page as a page. */
  const cardFolderOf = (tree: CourseFolder, path: string): CourseFolder | undefined => {
    const folder = findFolder(tree, folderOf(path));
    return folder !== undefined && isCardKind(folder.kind) && rules.descriptorOf(folder) === path ? folder : undefined;
  };

  return {
    /** This page read as its folder's card, or undefined when it is a page students read (STU-0470). */
    async cardOf(path: string, markdown: string): Promise<CardPage | undefined> {
      const folder = cardFolderOf(await rules.buildTree(fs), path);
      return folder === undefined ? undefined : readCard(markdown, folder.kind!);
    },

    /** Which of these pages in a folder Tutors reads only as the folder's card (STU-0474). */
    async cardPages(paths: readonly string[]): Promise<Set<string>> {
      if (paths.length === 0) return new Set();
      const tree = await rules.buildTree(fs);
      return new Set(paths.filter((path) => cardFolderOf(tree, path) !== undefined));
    },

    async planCard(opened: OpenedPage, title: string, summary: string, moveRest: boolean): Promise<PagePlan> {
      const card = opened.card;
      if (card === undefined) return { ok: false, message: "This page isn't a card, so it is saved as a page." };
      if (decode(await fs.read(opened.path)) !== opened.markdown)
        return { ok: false, message: "This page changed on your computer after you opened it. Close it and open it again so nothing is lost." };
      if (title.trim() === "") return { ok: false, message: "Give the card a title: it is the first thing students read." };
      const moving = moveRest && card.rest !== "" && NOTE_HOLDERS.includes(card.kind);
      const saved = writeCard({ settings: card.settings, title, summary }, moving ? "" : card.rest);
      if (saved === opened.markdown) return { ok: false, message: "There are no changes to save." };
      const ops: FileOp[] = [{ op: "write", path: opened.path, content: encode(saved) }];
      let summaryLine = `Save the card for "${title.trim()}"`;
      if (moving) {
        const folder = folderOf(opened.path);
        const note = joined(
          joined(
            folder,
            nextItemFolder(
              "note",
              (await fs.list(folder)).map((entry) => entry.name),
            ),
          ),
          "note.md",
        );
        ops.push({ op: "write", path: note, content: encode(noteFromRest(title, card.rest)) });
        summaryLine += `, and move the rest of its writing into a new note, ${note}, that students can read`;
      }
      return { ok: true, plan: { id: deps.newId(), summary: summaryLine, ops } };
    },
  };
}
