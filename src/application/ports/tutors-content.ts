/**
 * The content of the courses behind the Tutors cards (ADR 0081): each course's writing, which Studio carries, and
 * its pictures, PDFs and archives, downloaded from the course's own site when a card is added.
 */
export interface TutorsContentPort {
  /** The course's content file (tutors-card-content/1) as text; throws when Studio doesn't carry it. */
  writing(course: string): Promise<string>;
  /** One file of a course from its site, by its full address; throws when it can't be downloaded. */
  download(url: string): Promise<Uint8Array>;
}
