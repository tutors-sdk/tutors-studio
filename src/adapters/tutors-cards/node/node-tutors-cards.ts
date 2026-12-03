import { readFile } from "node:fs/promises";
import type { TutorsCardsPort } from "../../../application/ports/tutors-cards.ts";

/** The Tutors cards from a file on this computer, for the headless adapter's `cards --from <file>` (ADR 0080). */
export function fileTutorsCards(path: string): TutorsCardsPort {
  return {
    async read() {
      try {
        return await readFile(path, "utf8");
      } catch {
        throw new Error(`Studio couldn't read the Tutors cards in ${path}.`);
      }
    },
  };
}
