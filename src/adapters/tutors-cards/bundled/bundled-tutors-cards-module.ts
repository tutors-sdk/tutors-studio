import type { TutorsCardsPort } from "../../../application/ports/tutors-cards.ts";

/**
 * The Tutors cards Studio carries (ADR 0080, STU-0508), for Studio's command line, which Node runs and esbuild
 * bundles into one file (`headless cards`): the harvest imported as a module, so it travels inside that file.
 */
export const bundledTutorsCardsModule: TutorsCardsPort = {
  async read() {
    const { default: cards } = await import("./catalogue-cards.json", { with: { type: "json" } });
    return JSON.stringify(cards);
  },
};
