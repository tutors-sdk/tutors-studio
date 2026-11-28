/** One file of the Studio guide: its path inside the course, "/"-separated, and its bytes. */
export interface GuideFile {
  path: string;
  content: Uint8Array;
}

/** Driven port: the Studio guide's files as this copy of Studio carries them (ADR 0072). */
export interface GuidePort {
  /** Every file of the guide course, in no particular order; none when this Studio carries no guide. */
  files(): Promise<GuideFile[]>;
}
