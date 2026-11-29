import { EditorSelection, Transaction, type EditorState, type TransactionSpec } from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";
import { splitSettings } from "../domain/plain-writing.ts";

/** The words selected when the helper read the page, so the answer goes where they were. */
export interface ReadRange {
  from: number;
  to: number;
  text: string;
}

/** The page in the markdown editor as the helper gives it to the assistant (ADR 0075): its writing without settings, and the selection. */
export function readSource(state: EditorState): { text: string; selected: string; range: ReadRange } {
  const { from, to } = state.selection.main;
  const selected = state.sliceDoc(from, to);
  return { text: splitSettings(state.doc.toString()).writing, selected, range: { from, to, text: selected } };
}

/**
 * The assistant's Markdown as one change in the markdown editor, kept apart in its history so one Undo takes
 * it all back (STU-0389): in place of the words read, if they are still where they were (else at the cursor),
 * or as the page's whole writing, the settings at the top kept as they are.
 */
export function sourceChange(state: EditorState, markdown: string, into: "selection" | "page", range?: ReadRange): TransactionSpec {
  const annotations = [isolateHistory.of("full"), Transaction.userEvent.of("input.assistant")];
  if (into === "selection") {
    const at = range && state.sliceDoc(range.from, range.to) === range.text ? range : state.selection.main;
    return { changes: { from: at.from, to: at.to, insert: markdown }, selection: EditorSelection.cursor(at.from + markdown.length), annotations, scrollIntoView: true };
  }
  const doc = state.doc.toString();
  const { settings } = splitSettings(doc);
  const writing = markdown.endsWith("\n") ? markdown : `${markdown}\n`;
  return { changes: { from: settings.length, to: doc.length, insert: writing }, selection: EditorSelection.cursor(settings.length), annotations, scrollIntoView: true };
}
