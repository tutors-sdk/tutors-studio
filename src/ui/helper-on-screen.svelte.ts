import type { CompanionPort } from "../application/companion/companion.ts";
import type { AskContext } from "../application/ports/assistant.ts";
import { WRITE_NEEDS_ASSISTANT } from "../domain/page-writing.ts";
import { trailTo, type MapNode } from "../domain/course-map.ts";
import { lecturerFindings, type Finding } from "../domain/finding.ts";
import type { EditorOnScreen } from "./page-on-screen.ts";
import { WorkQueue, type QueuedTask } from "../application/companion/work-queue.ts";
import { samePlace, type TaskPlace } from "../domain/work-queue.ts";
import { windowLane } from "../application/assistant-lane.ts";

/** What the window has on screen, as App.svelte knows it. */
export interface WindowNow {
  /** The pane open over the course ("editing", "writing", "check" ...), "settings", or null for the course map. */
  pane: string | null;
  node: MapNode | null;
  view: { map: MapNode; findings: Finding[] } | null;
  course: { key: string; name: string; companion: CompanionPort } | null;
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

/** How the helper takes the lecturer back to where a queued task was asked (STU-0402), as App.svelte does it. */
export interface HelperRoutes {
  /** Opens the course in that folder; false when it can't (it was moved, or Studio can't open courses by folder here). */
  openCourse: (key: string) => Promise<boolean>;
  /** Shows the week or item at that path, closing Settings or the library over it. */
  select: (path: string) => void;
  /** Opens the page in the editor it was being written in. */
  openPage: (path: string, editor: "writing" | "editing") => Promise<void>;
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
 * questions asked with that page as it stands (STU-0388), its writing put into the editor (STU-0389), and the
 * queue that work waits in while the lecturer goes elsewhere (ADR 0076).
 */
export class HelperOnScreen {
  editor = $state<EditorOnScreen | null>(null);
  /** The queue's tasks as they stood at its last change, for the helper to show (STU-0399). */
  tasks = $state.raw<QueuedTask[]>([]);
  readonly #queue = new WorkQueue(() => {
    this.tasks = this.#queue.tasks.map((task) => ({ ...task }));
    this.#countOthers();
  });
  readonly #window: () => WindowNow;
  readonly #now: () => ScreenNow;

  readonly #routes: HelperRoutes | undefined;

  /** `routes` take the lecturer back to where a task was asked (STU-0402). */
  constructor(window: () => WindowNow, routes?: HelperRoutes) {
    this.#window = window;
    this.#now = () => screenNow(window());
    this.#routes = routes;
    windowLane.watch((size) => {
      this.#laneSize = size;
      this.#countOthers();
    });
  }

  /** Back to where a task was asked (STU-0402): its course, opened again if another is open, its week or item, then its page in the editor it was in. */
  readonly goTo = async (place: TaskPlace) => {
    const routes = this.#routes;
    if (!routes || place.courseKey === null) return;
    if (place.courseKey !== (this.#window().course?.key ?? null) && !(await routes.openCourse(place.courseKey))) return;
    routes.select(place.path);
    if (place.page) await routes.openPage(place.page.path, place.page.editor);
  };

  /** Given to each editor: it hands itself up when on screen and null when it closes; writing waiting for its page goes in (STU-0401). */
  readonly hold = (editor: EditorOnScreen | null) => {
    this.editor = editor;
    const place = editor ? this.place() : null;
    this.#queue.opened(editor && place?.page ? { courseKey: place.courseKey, path: place.page.path, editor } : null);
  };

  /** Where the lecturer is now, as a task remembers it (STU-0398). */
  place(): TaskPlace {
    const window = this.#window();
    const now = this.#now();
    const editor = window.pane === "writing" || window.pane === "editing" ? window.pane : null;
    return {
      courseKey: window.course?.key ?? null,
      course: now.context.course ?? null,
      path: window.node?.path ?? "",
      where: now.context.where,
      trail: now.context.trail ?? [],
      page: window.page && editor && now.pageTitle !== null ? { path: window.page.path, title: now.pageTitle, editor } : null,
    };
  }

  /** Queues a question, asked with the screen and the page as they stand now (STU-0396, STU-0398). */
  readonly ask = (question: string) => {
    const now = this.#now();
    const page = this.editor && now.pageTitle !== null ? { title: now.pageTitle, ...withoutAt(this.editor.read()) } : undefined;
    this.#added();
    this.#queue.ask(question, { place: this.place(), context: { ...now.context, ...(page ? { page } : {}) }, companion: now.companion ?? now.guide });
  };

  /** Queues writing for the page open in an editor, with the page as it stands now (STU-0396, STU-0398). */
  readonly write = (request: string) => {
    const now = this.#now();
    if (!this.editor || now.pageTitle === null || now.companion === null || now.writer === null) return;
    const { at, ...read } = this.editor.read();
    this.#added();
    this.#queue.write(request, {
      place: this.place(),
      context: now.context,
      companion: now.companion,
      page: { title: now.pageTitle, ...read },
      at,
      editor: this.editor,
      by: now.writer,
    });
  };

  readonly cancel = (id: number) => this.#queue.cancel(id);
  readonly clear = () => this.#queue.clear();

  /** Whether a task was asked from the screen the lecturer is on now. */
  readonly here = (task: QueuedTask) => samePlace(task.place, this.place());

  /** The queue as the helper shows and adds to it (ADR 0076). */
  get queue() {
    return {
      ...{ tasks: this.tasks, ask: this.ask, write: this.write, cancel: this.cancel, clear: this.clear, here: this.here },
      ...{ goTo: (task: QueuedTask) => void this.goTo(task.place), fresh: this.fresh, seeAll: this.seeAll, shown: this.shown, show: this.show, others: this.others },
    };
  }

  /** Requests in the assistant's one lane that came from Studio's other buttons, waiting or being answered (STU-0437). */
  others = $state(0);
  #laneSize = 0;
  #countOthers() {
    this.others = Math.max(0, this.#laneSize - (this.tasks.some((task) => task.state === "working") ? 1 : 0));
  }

  /** Whether the queue's side panel is open (STU-0433). It opens by itself the first time work is queued (STU-0435). */
  shown = $state(false);
  #shownOnce = false;
  readonly show = (open: boolean) => {
    this.shown = open;
    this.#shownOnce = true;
  };
  /** The tasks finished that the lecturer has seen, in the helper or the side panel. */
  #seen = $state(new Set<number>());
  /** How many tasks finished since the lecturer last looked (STU-0399, STU-0434). */
  get fresh() {
    return this.tasks.filter((task) => (task.state === "done" || task.state === "failed") && !this.#seen.has(task.id)).length;
  }
  readonly seeAll = () => {
    const finished = this.tasks.filter((task) => task.state === "done" || task.state === "failed").map((task) => task.id);
    if (finished.some((id) => !this.#seen.has(id))) this.#seen = new Set(finished);
  };
  /** The first piece of work queued opens the side panel, so the lecturer sees where it went (STU-0435). */
  #added() {
    if (!this.#shownOnce) this.show(true);
  }

  /** What the helper offers while a page is open in an editor of an open course; null otherwise (STU-0392 when no assistant is chosen). */
  get page() {
    const now = this.#now();
    if (this.editor === null || now.pageTitle === null || now.companion === null) return null;
    return { title: now.pageTitle, needs: now.writer === null ? WRITE_NEEDS_ASSISTANT : null };
  }
}

const withoutAt = ({ text, selected }: { text: string; selected: string }) => ({ text, selected });
