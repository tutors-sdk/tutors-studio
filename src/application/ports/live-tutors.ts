import type { Failure } from "./publishing.ts";

/** After a change: the course rebuilt and Tutors refreshed (`ms`: how long the rebuild took), or the build's failure while Tutors keeps the last build. */
export type LiveUpdate = { ok: true; ms: number } | Failure;

/**
 * Driving port: the course live in Tutors on this computer (ADR 0042, STU-0164..STU-0170): the Tutors inside
 * Studio by default, or the lecturer's own copy (ADR 0045, STU-0176..STU-0178). The UI and the headless `live`
 * command both drive it.
 */
export interface LiveTutorsPort {
  /** The copy of Tutors the lecturer chose before (Advanced), or null for the Tutors inside Studio. */
  folder(): Promise<string | null>;
  /** Whether the lecturer may use a copy of Tutors of their own: Advanced mode (STU-0309, STU-0310). */
  ownAllowed(): Promise<boolean>;
  /** Remembers `folder` as the lecturer's copy of Tutors if it can run the reader; otherwise says what to do and remembers nothing. */
  choose(folder: string): Promise<{ ok: true } | Failure>;
  /** Forgets the lecturer's own copy, so the course shows in the Tutors inside Studio again. */
  forget(): Promise<void>;
  /** Whether this Studio can show a course in a Tutors of its own, with no copy of the lecturer's (ADR 0045). */
  readonly inside: boolean;
  /** Opens Tutors' own home page in the Tutors window, with no course built or served (STU-0311). */
  home(progress?: (step: string) => void): Promise<{ ok: true; link: string } | Failure>;
  /**
   * Opens the Studio guide in Tutors on this computer (STU-0441): the guide's build that Studio carries, shown in the
   * Tutors window or the browser as Tutors opens, with nothing built and no folder asked for.
   */
  guide(progress?: (step: string) => void): Promise<{ ok: true; link: string } | Failure>;
  /** Builds the course, serves it, makes sure the reader runs, and shows the course in it. */
  start(progress?: (step: string) => void): Promise<{ ok: true; link: string } | Failure>;
  /**
   * Heard after a change to the course: tells the Tutors window it is updating, rebuilds, and refreshes Tutors (or
   * tells the window the change didn't build). Changes heard during a rebuild cause one more, not one each.
   */
  changed(): Promise<LiveUpdate>;
  /** Stops serving the course, and the reader if Studio started it. */
  stop(): Promise<void>;
  /** Whether the course is live now. */
  readonly live: boolean;
  /** The link to the course in Tutors while it is live. */
  readonly link: string | null;
}
