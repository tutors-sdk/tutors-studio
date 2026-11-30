import type { LibraryVisit } from "../../domain/library-tutors.ts";

/**
 * Driven port: the Studio guide in Tutors on this computer (ADR 0078). Studio carries the guide already built
 * for Tutors, serves that build on this computer only, and lists it on the reader's home page in the Tutors
 * window. The Tauri adapter does this on the Rust side; the Node adapter serves the scenarios.
 */
export interface TutorsGuidePort {
  /** Serves the guide's build, once; the port it is served on, or null when this copy of Studio carries none. */
  serve(): Promise<number | null>;
  /**
   * Lists the guide on the reader's home page at `link` once the Tutors window shows it, taking off the guide
   * listed before under another port, and leaving the library and every other course there as they are.
   */
  list(link: string, guide: LibraryVisit): Promise<void>;
  /**
   * Where to open Tutors' home page at `link` in the lecturer's browser so that it lists the guide (STU-0432): a page
   * of Studio's own on the reader inside Studio that lists it and goes on to the home page, or `link` itself on a
   * reader Studio doesn't serve, such as a developer's own copy.
   */
  browserHome(link: string, guide: LibraryVisit): Promise<string>;
}
