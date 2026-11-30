import type { AssistantPort } from "./ports/assistant.ts";

/**
 * One lane to the assistant for the whole window (ADR 0076, STU-0437): every request, whichever button or
 * queue it came from, waits for the one before it to finish. A model on a laptop answers one thing at a time,
 * and a second request sent while it works used to fail; now it waits its turn instead.
 */
export class AssistantLane {
  #tail: Promise<unknown> = Promise.resolve();
  #waiting = 0;
  readonly #listeners = new Set<(size: number) => void>();

  /** Calls `listener` with the lane's size whenever a request joins or leaves it; returns how to stop. */
  watch(listener: (size: number) => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }

  #changed() {
    for (const listener of this.#listeners) listener(this.#waiting);
  }

  /** How many requests are in the lane, the one being answered included. */
  get size(): number {
    return this.#waiting;
  }

  /** Runs `work` once everything ahead of it has finished, whether that succeeded or failed. */
  run<T>(work: () => Promise<T>): Promise<T> {
    this.#waiting++;
    this.#changed();
    const turn = this.#tail.then(work, work);
    const done = () => {
      this.#waiting--;
      this.#changed();
    };
    this.#tail = turn.then(done, done);
    return turn;
  }
}

/** The assistant, every request through `lane`, so no two are ever in flight at once (STU-0437). */
export function oneAtATime(assistant: AssistantPort, lane: AssistantLane): AssistantPort {
  return {
    capabilities: () => assistant.capabilities(),
    explain: (finding) => lane.run(() => assistant.explain(finding)),
    answer: (question, context) => lane.run(() => assistant.answer(question, context)),
    suggest: (task, context) => lane.run(() => assistant.suggest(task, context)),
    draft: (kind, brief) => lane.run(() => assistant.draft(kind, brief)),
    review: (findings) => lane.run(() => assistant.review(findings)),
  };
}

/** The window's one lane (STU-0437): main.ts makes every assistant through it, and the work queue shows what else waits in it. */
export const windowLane = new AssistantLane();
