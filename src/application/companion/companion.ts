import { AssistantUnavailable, type AskContext, type AssistantPort } from "../ports/assistant.ts";
import { describeWrite } from "../assistant-prompts.ts";
import { WRITE_NEEDS_ASSISTANT, WROTE_NOTHING, headingsLeftOut, unfenced, writeInto, type PageOnScreen, type WriteInto } from "../../domain/page-writing.ts";
import { answerFromGuide, type GuideAnswer } from "./guide.ts";

export interface CompanionAnswer extends GuideAnswer {
  by: "assistant" | "guide";
  /** Why the assistant couldn't answer, shown beside the guide's answer. */
  problem?: string;
}

/** The assistant's words for the page open in an editor, and where they go; or why there are none (ADR 0075). */
export type PageWriting = { ok: true; markdown: string; into: WriteInto; leftOut: string[] } | { ok: false; message: string };

export interface CompanionPort {
  ask(question: string, context: AskContext): Promise<CompanionAnswer>;
  /**
   * Words for the page open in an editor, for the editor to put in as one change the lecturer can undo
   * (STU-0389). Writes nothing: the page changes on disk only when the lecturer saves it and accepts the plan.
   */
  write(request: string, context: AskContext & { page: PageOnScreen }): Promise<PageWriting>;
}

/** Answers what the lecturer asks: the assistant's words when one can answer, else Studio's own guide. It holds no way to write to a course. */
export function createCompanion(deps: { assistant: AssistantPort }): CompanionPort {
  return {
    async ask(question, context) {
      const guide = answerFromGuide(question);
      try {
        const text = await deps.assistant.answer(question, context);
        return text === "" ? { ...guide, by: "guide" } : { text, action: guide.action, by: "assistant" };
      } catch (error) {
        if (error instanceof AssistantUnavailable) return { ...guide, by: "guide", problem: error.message };
        throw error;
      }
    },
    async write(request, context) {
      let answer: string;
      try {
        answer = unfenced(await deps.assistant.draft("page", describeWrite(request, context)));
      } catch (error) {
        if (error instanceof AssistantUnavailable) return { ok: false, message: error.message };
        throw error;
      }
      if (answer === "") return { ok: false, message: deps.assistant.capabilities().modelId === null ? WRITE_NEEDS_ASSISTANT : WROTE_NOTHING };
      const into = writeInto(context.page);
      return { ok: true, markdown: answer, into, leftOut: into === "page" ? headingsLeftOut(context.page.text, answer) : [] };
    },
  };
}
