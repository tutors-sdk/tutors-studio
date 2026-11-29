import type { CompanionPort } from "../application/companion/companion.ts";
import type { AskContext } from "../application/ports/assistant.ts";
import { WRITE_NEEDS_ASSISTANT } from "../domain/page-writing.ts";
import { trailTo, type MapNode } from "../domain/course-map.ts";
import { lecturerFindings, type Finding } from "../domain/finding.ts";
import { writeIntoEditor, type EditorOnScreen } from "./page-on-screen.ts";

/** What the window has on screen, as App.svelte knows it. */
export interface WindowNow {
  /** The pane open over the course ("editing", "writing", "check" ...), "settings", or null for the course map. */
  pane: string | null;
  node: MapNode | null;
  view: { map: MapNode; findings: Finding[] } | null;
  course: { name: string; companion: CompanionPort } | null;
  /** The page open in an editor, or null. */
  page: { path: string } | null;
  fileNames: boolean;
  guide: CompanionPort;
  /** The assistant chosen in Settings; null for none. */
  chosen: { provider: string } | null;
}

const PANES: Record<string, string> = { editing: "The markdown editor", writing: "Writing a page", check: "Check and publish", publishing: "Publishing", settings: "Settings" };

/** The screen as the helper reads it: which screen, the course, the week and item, the checker's sentences, and who writes (STU-0387). */
export function screenNow(window: WindowNow): ScreenNow {
  const findings = window.view?.findings ?? [];
  return {
    context: {
      where: (window.pane && PANES[window.pane]) ?? window.node?.title ?? window.node?.name ?? "The start screen",
      problems: (window.fileNames ? findings : lecturerFindings(findings)).slice(0, 30).map((finding) => finding.message),
      ...(window.course ? { course: window.view?.map.title ?? window.course.name, trail: window.view && window.node ? trailTo(window.view.map, window.node.path) : [] } : {}),
    },
    companion: window.course?.companion ?? null,
    guide: window.guide,
    pageTitle: window.page ? (window.node?.title ?? window.page.path) : null,
    writer: window.chosen === null ? null : window.chosen.provider === "ollama" ? "The model on this computer" : "Claude",
  };
}

/** The screen as the helper reads it at the moment the lecturer asks (ADR 0075). */
export interface ScreenNow {
  /** The screen, the course, the week and item, and the checker's sentences (STU-0387). */
  context: AskContext;
  /** The open course's companion, or null with none open. */
  companion: CompanionPort | null;
  /** Studio's own guide, which answers with no course open. */
  guide: CompanionPort;
  /** The title of the page open in an editor, or null when none is. */
  pageTitle: string | null;
  /** Who writes, as the editor names it afterwards; null when no assistant is chosen. */
  writer: string | null;
}

/**
 * What the helper knows of the screen, kept out of App.svelte: the page an editor hands up while it is open,
 * questions asked with that page as it stands (STU-0388), and its writing put into the editor (STU-0389).
 */
export class HelperOnScreen {
  editor = $state<EditorOnScreen | null>(null);
  readonly #now: () => ScreenNow;

  constructor(window: () => WindowNow) {
    this.#now = () => screenNow(window());
  }

  /** Given to each editor: it hands itself up when on screen and null when it closes. */
  readonly hold = (editor: EditorOnScreen | null) => void (this.editor = editor);

  readonly ask = (question: string) => {
    const now = this.#now();
    const page = this.editor && now.pageTitle !== null ? { title: now.pageTitle, ...this.editor.read() } : undefined;
    return (now.companion ?? now.guide).ask(question, { ...now.context, ...(page ? { page } : {}) });
  };

  readonly write = (request: string) => {
    const now = this.#now();
    return writeIntoEditor(this.editor, now.writer === null ? null : now.companion, request, { ...now.context, title: now.pageTitle ?? "", by: now.writer ?? "" });
  };

  /** What the helper offers while a page is open in an editor of an open course; null otherwise (STU-0392 when no assistant is chosen). */
  get page() {
    const now = this.#now();
    if (this.editor === null || now.pageTitle === null || now.companion === null) return null;
    return { title: now.pageTitle, needs: now.writer === null ? WRITE_NEEDS_ASSISTANT : null, write: this.write };
  }
}
