import type { Finding } from "../../domain/finding.ts";
import type { PageOnScreen } from "../../domain/page-writing.ts";

export interface AssistantCapabilities {
  streaming: boolean;
  maxContext: number;
  /** False when content leaves the machine: such an adapter needs a per-course opt-in first (ADR 0006). */
  local: boolean;
  modelId: string | null;
}

export interface Suggestion {
  value: string;
  confidence: number;
  /** What the suggestion was based on, so the UI can show why. Never empty. */
  evidence: string[];
  /** The item it is about, by the name Studio gave it, when a task asks about several at once. */
  for?: string;
}

/**
 * What the assistant may know when the lecturer asks it something: the screen, where it sits in the course,
 * the checker's sentences, and the page open in an editor, if one is (ADR 0075). Never a page that isn't open.
 */
export interface AskContext {
  /** The screen or week the lecturer is on, as a title. */
  where: string;
  /** The checker's own sentences about this course. */
  problems: string[];
  /** The open course's title. */
  course?: string;
  /** The week and item on screen, as titles, the week first (STU-0387). */
  trail?: string[];
  /** The page open in an editor, with its words as they stand on screen (STU-0388). */
  page?: PageOnScreen;
}

export type SuggestTask = "title" | "icon" | "summary" | "order" | "serves";
export type DraftKind = "note" | "lab-steps" | "handbook" | "calendar-row" | "outcomes" | "page";

/**
 * Driven port: a model that helps the lecturer (ADR 0005). Ollama, Claude, ChatGPT, Gemini or none.
 * No method writes. Draft and suggest answer in text; Studio turns the text into a plan, which goes
 * through the same accept-then-apply gate as a drop (ADR 0036).
 */
export interface AssistantPort {
  capabilities(): AssistantCapabilities;
  explain(finding: Finding): Promise<string>;
  /** Answers a question the lecturer typed; "" when no assistant is bound. Writes nothing (ADR 0023). */
  answer(question: string, context: AskContext): Promise<string>;
  /**
   * Suggestions for a task. "order" is given a week's items as JSON under `items` and answers one suggestion
   * per item, in the order it suggests, each `for` the item's name with the title it suggests as its value.
   * "serves" is given the course's outcomes under `outcomes` and a week's items under `items`, both as JSON,
   * and answers one suggestion per item, `for` its name, its value the outcome ids it serves joined by commas
   * (ADR 0048).
   */
  suggest(task: SuggestTask, context: Record<string, string>): Promise<Suggestion[]>;
  /**
   * A draft from the lecturer's brief; "lab-steps" is markdown with each step under a level-one heading,
   * "outcomes" is JSON, {"outcomes": [{"text", "level"}]}, from a module description (ADR 0048); "page" is Markdown for the
   * page open in an editor, from the brief `describeWrite` makes (ADR 0075). "" when it drafts none.
   */
  draft(kind: DraftKind, brief: string): Promise<string>;
  review(findings: readonly Finding[]): Promise<string[]>;
}

/** Why a chosen assistant couldn't answer, in the lecturer's words. Callers fall back to the rule's own message and show this beside it. */
export class AssistantUnavailable extends Error {}
