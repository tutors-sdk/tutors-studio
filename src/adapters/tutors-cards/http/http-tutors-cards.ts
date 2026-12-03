import type { TutorsCardsPort } from "../../../application/ports/tutors-cards.ts";

/**
 * The Tutors cards harvest over HTTPS (ADR 0080): the file the release harness publishes, read with the platform's
 * own fetch (the window's, or Node's for the headless adapter). raw.githubusercontent.com answers any origin, and
 * the window's connect-src allows it.
 */
export function httpTutorsCards(url: string, timeoutMs = 15_000): TutorsCardsPort {
  return {
    async read() {
      let response: Response;
      try {
        response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/json" } });
      } catch {
        throw new Error("Studio couldn't reach the Tutors cards. Check this computer is online, then try again.");
      }
      if (!response.ok) throw new Error(`Studio couldn't read the Tutors cards (${response.status}). Try again later.`);
      return response.text();
    },
  };
}
