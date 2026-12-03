import type { TutorsCardsPort } from "../../../application/ports/tutors-cards.ts";

/** Where `pnpm bundle cards` writes the harvest this build of Studio carries, from the repository root. */
export const BUNDLED_CARDS = "src/adapters/tutors-cards/bundled/catalogue-cards.json";

/**
 * The Tutors cards as this build of Studio carries them (ADR 0080, STU-0508): the release harness's harvest of
 * catalogue.tutors.dev, committed beside this file by `pnpm bundle cards`. In the window it is an asset of the app,
 * fetched from the app itself the first time cards are wanted, so a lecturer searches and adds cards with no network
 * and the several megabytes are never parsed as script.
 */
export const bundledTutorsCards: TutorsCardsPort = {
  async read() {
    const { default: url } = await import("./catalogue-cards.json?url");
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Studio couldn't read the Tutors cards it carries (${response.status}).`);
    return response.text();
  },
};
