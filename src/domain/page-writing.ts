/**
 * The assistant writing into the page open in an editor (ADR 0075): what the lecturer's page looks like to
 * it, how its answer is read, and the sentences Studio says about it. Nothing here writes to a course; the
 * words land in the editor, and only Save (a plan the lecturer accepts) writes the page.
 */

/** The page open in an editor, as the assistant is given it: its title, its words as they stand (unsaved ones too), and any selection. */
export interface PageOnScreen {
  title: string;
  /** The page's writing, without the settings between --- lines at its top. */
  text: string;
  /** The words the lecturer selected; "" when nothing is selected. */
  selected: string;
}

/** Where the assistant's words go: in place of the selection, or as the whole page's writing. */
export type WriteInto = "selection" | "page";

/** A selection is written in place of; with none, the assistant answers the whole page, skeleton filled in (STU-0390). */
export const writeInto = (page: PageOnScreen): WriteInto => (page.selected.trim() === "" ? "page" : "selection");

/** An answer wrapped in one ``` fence (as small models often do) without it; any other answer as it came. */
export function unfenced(answer: string): string {
  const found = /^\s*(`{3,}|~{3,})[ \t]*(?:markdown|md)?[ \t]*\r?\n([\s\S]*?)\r?\n\1[ \t]*\s*$/i.exec(answer);
  return (found ? found[2] : answer).trim();
}

/** The headings a page's writing holds, in order, leaving out lines inside code blocks. */
export function headingsOf(markdown: string): string[] {
  const found: string[] = [];
  let fence: string | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const opens = /^\s*(`{3,}|~{3,})/.exec(line);
    if (opens) {
      if (fence === null) fence = opens[1][0];
      else if (opens[1][0] === fence) fence = null;
      continue;
    }
    if (fence !== null) continue;
    const heading = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) found.push(heading[1].trim());
  }
  return found;
}

/** The lecturer's headings the assistant's page no longer has (STU-0393). */
export function headingsLeftOut(before: string, after: string): string[] {
  const kept = new Set(headingsOf(after).map((heading) => heading.toLowerCase()));
  return headingsOf(before).filter((heading) => !kept.has(heading.toLowerCase()));
}

/** What the editor says once the assistant has written into it (STU-0389), and the headings it left out (STU-0393). */
export function wroteInto(by: string, into: WriteInto, leftOut: readonly string[]): string {
  const what = into === "selection" ? `${by} rewrote the words you selected.` : `${by} wrote into this page.`;
  const missing = leftOut.length === 0 ? "" : ` It left out your ${leftOut.length === 1 ? "heading" : "headings"} ${leftOut.map((heading) => `“${heading}”`).join(", ")}.`;
  return `${what}${missing} Read it, then Save to keep it, or Undo to take it back. Nothing is saved yet.`;
}

/** Why there is nothing to write with, when no assistant is chosen (STU-0392). */
export const WRITE_NEEDS_ASSISTANT = "Writing into a page needs an assistant. Turn on Advanced mode and choose one in Settings, under Assistant.";

/** When the assistant answered nothing to write (STU-0391). */
export const WROTE_NOTHING = "The assistant gave nothing to put in the page, so it is as you left it.";
