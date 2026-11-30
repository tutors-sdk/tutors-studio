import type { CompanionPort } from "../application/companion/companion.ts";
import type { OpenPage } from "../application/companion/work-queue.ts";
import type { AskContext } from "../application/ports/assistant.ts";
import { WRITE_NEEDS_ASSISTANT, wroteInto } from "../domain/page-writing.ts";

/**
 * The page open in an editor, as the helper reaches it (ADR 0075): the editor hands one of these up while
 * it is on screen and null when it closes, so the helper can read the words as they stand and put the
 * assistant's words in. Putting them in changes the editor only; Save and an accepted plan write the page.
 */
export type EditorOnScreen = OpenPage;

/**
 * "Write it in the page" (STU-0389): the page read as it stands, the assistant's words put into the editor,
 * and what the editor now says; or why nothing went in, the page left as it was (STU-0391, STU-0392).
 * The helper's queue (ADR 0076) does the same for work that waits its turn.
 */
export async function writeIntoEditor(
  editor: EditorOnScreen | null,
  companion: CompanionPort | null,
  request: string,
  context: AskContext & { title: string; by: string },
): Promise<{ ok: boolean; text: string }> {
  if (!editor || !companion) return { ok: false, text: WRITE_NEEDS_ASSISTANT };
  const { title, by, ...screen } = context;
  const { at, ...read } = editor.read();
  const written = await companion.write(request, { ...screen, page: { title, ...read } });
  if (!written.ok) return { ok: false, text: written.message };
  const said = wroteInto(by, written.into, written.leftOut);
  editor.put(written.markdown, written.into, said, at);
  return { ok: true, text: said };
}
