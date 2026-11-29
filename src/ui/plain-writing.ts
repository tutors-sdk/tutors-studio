/**
 * The plain-writing editor's building blocks (ADR 0026): TipTap with the marks and blocks a page needs,
 * reading and writing markdown through @tiptap/markdown. Used by PlainEditor and by its round-trip test.
 */
import { Editor, type Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Markdown } from "@tiptap/markdown";
import { TableKit } from "@tiptap/extension-table";
import { MathBlock } from "./math-block.ts";
import { splitSettings } from "../domain/plain-writing.ts";

export const plainExtensions = (): Extensions => [
  StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
  Image.configure({ inline: false }),
  TableKit,
  MathBlock,
  Markdown,
];

const settingsOf = new WeakMap<Editor, string>();

/** The whole page an editor holds: its settings at the top, kept as they were, then the writing. */
export const pageOf = (editor: Editor): string => (settingsOf.get(editor) ?? "") + editor.getMarkdown();

/**
 * An editor over a page's writing, mounted on `element` (or headless when it is undefined). Settings
 * between --- lines at the top aren't shown; `onChange` and `pageOf` give the page with them put back.
 */
export function plainEditor(markdown: string, element?: HTMLElement, onChange?: (markdown: string) => void): Editor {
  const { settings, writing } = splitSettings(markdown);
  const editor = new Editor({
    element,
    extensions: plainExtensions(),
    content: writing,
    contentType: "markdown",
    onUpdate: ({ editor }) => onChange?.(pageOf(editor)),
  });
  settingsOf.set(editor, settings);
  return editor;
}

/** What saving a page written plainly would write: the page as the editor reads it back. */
export const throughPlainWriting = (markdown: string): string => {
  const editor = plainEditor(markdown);
  try {
    return pageOf(editor);
  } finally {
    editor.destroy();
  }
};

/** The page as the helper gives it to the assistant (ADR 0075): the writing, and the words selected as plain text. */
export function readPlain(editor: Editor): { text: string; selected: string; range: { from: number; to: number } } {
  const { from, to } = editor.state.selection;
  return { text: editor.getMarkdown(), selected: from === to ? "" : editor.state.doc.textBetween(from, to, "\n\n"), range: { from, to } };
}

/**
 * The assistant's Markdown put into a page written plainly, as one change Undo takes back (STU-0389): in place
 * of `range` (the selection when the page was read), or as the whole writing, the settings at the top kept.
 */
export function putPlain(editor: Editor, markdown: string, into: "selection" | "page", range?: { from: number; to: number }) {
  const chain = editor.chain().focus();
  if (into === "selection" && range) chain.insertContentAt(range, markdown, { contentType: "markdown" }).run();
  else chain.setContent(markdown, { contentType: "markdown", emitUpdate: true }).run();
}
