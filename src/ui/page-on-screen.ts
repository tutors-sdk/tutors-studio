import type { CompanionPort } from "../application/companion/companion.ts";
import type { AskContext } from "../application/ports/assistant.ts";
import { WRITE_NEEDS_ASSISTANT, wroteInto, type WriteInto } from "../domain/page-writing.ts";

/**
 * The page open in an editor, as the helper reaches it (ADR 0075): the editor hands one of these up while
 * it is on screen and null when it closes, so the helper can read the words as they stand and put the
 * assistant's words in. Putting them in changes the editor only; Save and an accepted plan write the page.
 */
export interface EditorOnScreen {
  /** The page's writing as it stands (settings at the top left out), and the words selected, "" for none. */
  read(): { text: string; selected: string };
  /** Puts `markdown` in place of the selection, or as the page's writing, as one change Undo takes back, and shows `said` in the editor. */
  put(markdown: string, into: WriteInto, said: string): void;
}

/**
 * "Write it in the page" (STU-0389): the page read as it stands, the assistant's words put into the editor,
 * and what the editor now says; or why nothing went in, the page left as it was (STU-0391, STU-0392).
 */
export async function writeIntoEditor(
  editor: EditorOnScreen | null,
  companion: CompanionPort | null,
  request: string,
  context: AskContext & { title: string; by: string },
): Promise<{ ok: boolean; text: string }> {
  if (!editor || !companion) return { ok: false, text: WRITE_NEEDS_ASSISTANT };
  const { title, by, ...screen } = context;
  const written = await companion.write(request, { ...screen, page: { title, ...editor.read() } });
  if (!written.ok) return { ok: false, text: written.message };
  const said = wroteInto(by, written.into, written.leftOut);
  editor.put(written.markdown, written.into, said);
  return { ok: true, text: said };
}
