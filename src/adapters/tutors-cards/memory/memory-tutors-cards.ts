import type { TutorsCardsPort } from "../../../application/ports/tutors-cards.ts";

/** The Tutors cards from text held in memory: the browser preview's sample and the tests (ADR 0080). Null: unreachable. */
export function memoryTutorsCards(json: string | null): TutorsCardsPort {
  return {
    read: async () => {
      if (json === null) throw new Error("Studio couldn't reach the Tutors cards. Check this computer is online, then try again.");
      return json;
    },
  };
}
