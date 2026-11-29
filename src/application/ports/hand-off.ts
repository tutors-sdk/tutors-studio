import type { Plan } from "../../domain/plan.ts";
import type { GitOutcome, GitStatus } from "./publish.ts";

/** Where the course stands before it is handed off: the spec's "Ready to publish" is no errors and unpublished changes. */
export interface HandOffStatus {
  errors: number;
  git: GitStatus;
  /** True when the course's .gitignore leaves out the json/ folder the generator writes and Studio's bin (ADR 0074). */
  ignoresBuild: boolean;
}

/** Driving port: step 9's publish hand-off through git. */
export interface HandOffPort {
  status(): Promise<HandOffStatus>;
  /** The plan that adds json/ and .tutors-bin/, whichever is missing, to the course's .gitignore (creating it when there is none). Nothing is written. */
  planIgnoreBuild(): Promise<Plan>;
  /** The plan that adds the standard setup the course lacks before it is sent, or null when it has it all. Nothing is written. */
  planSetup(): Promise<Plan | null>;
  /** Commits and pushes, only for a course with no errors whose .gitignore leaves out json/ and the bin. */
  commitAndPush(message: string): Promise<GitOutcome>;
}
