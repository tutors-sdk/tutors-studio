/**
 * Driven port: the Tutors cards harvest (ADR 0080), the catalogue's courses and topics as cards, which the release
 * harness publishes each week. Studio only reads it. The adapter answers the file's text, or throws when it can't
 * be reached, in words the lecturer can read.
 */
export interface TutorsCardsPort {
  read(): Promise<string>;
}
