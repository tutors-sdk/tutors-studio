import type { AskContext } from "../ports/assistant.ts";
import type { CompanionAnswer, CompanionPort } from "./companion.ts";
import { wroteInto, type PageOnScreen, type WriteInto } from "../../domain/page-writing.ts";
import { PAGE_CHANGED, putLater, type TaskKind, type TaskPlace, type TaskState } from "../../domain/work-queue.ts";

/**
 * The page open in an editor, as the helper reaches it (ADR 0075): the editor hands one of these up while it
 * is on screen. `read` gives the words as they stand, the words selected and where they are (`at`, which only
 * that editor understands); `put` puts Markdown in place of `at`, or as the page's writing, as one change Undo
 * takes back, and shows `said` beside Undo. Putting words in changes the editor only, never the course.
 */
export interface OpenPage {
  read(): { text: string; selected: string; at?: unknown };
  put(markdown: string, into: WriteInto, said: string, at?: unknown): void;
}

/** One piece of work asked of the helper, with where it was asked and how it stands (ADR 0076). */
export interface QueuedTask {
  id: number;
  kind: TaskKind;
  /** What the lecturer asked, in their words. */
  request: string;
  place: TaskPlace;
  state: TaskState;
  /** The answer to a question, once there is one. */
  answer: CompanionAnswer | null;
  /** The writing for a page, once there is some; kept after it goes in so it can be copied if it can't. */
  markdown: string | null;
  /** What happened: what the editor said once the writing went in, or why the task couldn't be done. */
  said: string;
}

/** A question to ask later, with the screen as it stood when it was asked (STU-0398). */
export interface AskLater {
  place: TaskPlace;
  context: AskContext;
  companion: CompanionPort;
}

/** Writing for the page open in an editor, with the page as it stood when it was asked (STU-0398). */
export interface WriteLater extends AskLater {
  page: PageOnScreen;
  /** Where the selection was in the editor it was asked from. */
  at?: unknown;
  /** The editor it was asked from, to put the writing back exactly where it was if it is still on screen unchanged. */
  editor: OpenPage;
  /** Who writes, as the editor names it afterwards ("Claude", "The model on this computer"). */
  by: string;
}

/** Said on a task that failed in a way the assistant didn't explain (STU-0406). */
export const TASK_WENT_WRONG = "Something went wrong with this one. Nothing changed. Ask again, or go on with the rest of the queue.";

interface Job {
  task: QueuedTask;
  run: () => Promise<void>;
  /** For writing: the request as it was asked, and what came back. */
  write?: WriteLater;
  written?: { into: WriteInto; leftOut: string[] };
}

/**
 * The helper's queue (ADR 0076): work asked on one screen keeps going while the lecturer goes to another.
 * Tasks run one at a time in the order asked (STU-0397), each with the context it was asked with (STU-0398).
 * Writing for a page goes into that page's editor when the page is on screen, then or later (STU-0400,
 * STU-0401); nothing here writes to a course.
 */
export class WorkQueue {
  readonly #jobs: Job[] = [];
  #next = 1;
  #running = false;
  /** The page on screen in an editor, and which course and page it is; null when none is. */
  #open: { courseKey: string | null; path: string; editor: OpenPage } | null = null;

  constructor(private readonly changed: () => void = () => undefined) {}

  get tasks(): readonly QueuedTask[] {
    return this.#jobs.map((job) => job.task);
  }

  /** Queues a question (STU-0396). */
  ask(question: string, later: AskLater): QueuedTask {
    const job = this.#add("ask", question, later.place);
    job.run = async () => {
      const answer = await later.companion.ask(question, later.context);
      job.task.answer = answer;
      job.task.state = "done";
    };
    return this.#start(job);
  }

  /** Queues writing for the page open in an editor (STU-0396). */
  write(request: string, later: WriteLater): QueuedTask {
    const job = this.#add("write", request, later.place);
    job.write = later;
    job.run = async () => {
      const written = await later.companion.write(request, { ...later.context, page: later.page });
      if (!written.ok) {
        job.task.state = "failed";
        job.task.said = written.message;
        return;
      }
      job.task.markdown = written.markdown;
      job.written = { into: written.into, leftOut: written.leftOut };
      job.task.state = "ready";
      this.#putIfOpen(job);
    };
    return this.#start(job);
  }

  /** Takes a waiting task out of the queue; it is never done (STU-0405). A task already being worked on finishes. */
  cancel(id: number) {
    const job = this.#jobs.find((each) => each.task.id === id);
    if (!job || job.task.state !== "waiting") return;
    job.task.state = "cancelled";
    this.changed();
  }

  /** Lets go of finished, failed and cancelled tasks; waiting, working and ready ones stay. */
  clear() {
    const keep = this.#jobs.filter((job) => job.task.state === "waiting" || job.task.state === "working" || job.task.state === "ready");
    this.#jobs.splice(0, this.#jobs.length, ...keep);
    this.changed();
  }

  /**
   * The editor on screen and the page it holds, handed up as editors open and close (null). Writing that
   * was waiting for that page goes in now, oldest first (STU-0401).
   */
  opened(page: { courseKey: string | null; path: string; editor: OpenPage } | null) {
    this.#open = page;
    for (const job of this.#jobs) if (job.task.state === "ready") this.#putIfOpen(job);
  }

  /** How many tasks wait, work, or are ready, for the helper to show (STU-0399). */
  get states(): TaskState[] {
    return this.#jobs.map((job) => job.task.state);
  }

  #add(kind: TaskKind, request: string, place: TaskPlace): Job {
    const task: QueuedTask = { id: this.#next++, kind, request, place, state: "waiting", answer: null, markdown: null, said: "" };
    return { task, run: async () => undefined };
  }

  #start(job: Job): QueuedTask {
    this.#jobs.push(job);
    this.changed();
    void this.#pump();
    return job.task;
  }

  /** Works through the queue one task at a time, in order; a task that fails says why and the next goes on (STU-0406). */
  async #pump() {
    if (this.#running) return;
    this.#running = true;
    try {
      for (let job = this.#waiting(); job; job = this.#waiting()) {
        job.task.state = "working";
        this.changed();
        try {
          await job.run();
        } catch {
          job.task.state = "failed";
          job.task.said = TASK_WENT_WRONG;
        }
        this.changed();
      }
    } finally {
      this.#running = false;
    }
  }

  #waiting = () => this.#jobs.find((job) => job.task.state === "waiting");

  /** Puts ready writing into its page if that page is the one on screen in an editor (STU-0400, STU-0403, STU-0404). */
  #putIfOpen(job: Job) {
    const open = this.#open;
    const later = job.write;
    const page = job.task.place.page;
    if (!open || !later || !job.written || !page || job.task.markdown === null) return;
    if (open.courseKey !== job.task.place.courseKey || open.path !== page.path) return;
    const { into, leftOut } = job.written;
    const markdown = job.task.markdown;
    const now = open.editor.read();
    const said = wroteInto(later.by, into, leftOut);
    if (open.editor === later.editor && now.text === later.page.text) {
      open.editor.put(markdown, into, said, later.at);
      job.task.said = said;
    } else {
      const put = putLater(later.page, now.text, markdown, into);
      if (!put.ok) {
        job.task.state = "failed";
        job.task.said = put.message;
        this.changed();
        return;
      }
      const told = put.changed ? `${said}${PAGE_CHANGED}` : said;
      open.editor.put(put.writing, "page", told);
      job.task.said = told;
    }
    job.task.state = "done";
    this.changed();
  }
}
