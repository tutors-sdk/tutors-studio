import type { TutorsCardsPort } from "../../../application/ports/tutors-cards.ts";

/** Where `pnpm bundle cards` writes the harvest this build of Studio carries, from the repository root. */
export const BUNDLED_CARDS = "src/adapters/tutors-cards/bundled/catalogue-cards.json";

/**
 * The Tutors cards as this build of Studio carries them (ADR 0080, STU-0508): the release harness's harvest of
 * catalogue.tutors.dev, committed beside this file by `pnpm bundle cards` and bundled with the app, so a lecturer
 * searches and adds cards with no network. Loaded the first time cards are wanted, as a chunk of its own.
 */
export const bundledTutorsCards: TutorsCardsPort = {
  async read() {
    const { default: cards } = await import("./catalogue-cards.json", { with: { type: "json" } });
    return JSON.stringify(cards);
  },
};
