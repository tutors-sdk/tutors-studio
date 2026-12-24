import type { TutorRun } from "../../domain/tutor-cases.ts";
import { defaultAppearance, type Appearance } from "../../domain/appearance.ts";
import type { UpdateChannel } from "../../domain/updates.ts";
import type { LastPublish } from "../../domain/changes.ts";
import type { RememberedLibrary } from "../../domain/library.ts";

/** Driven port: typed per-user settings. SQLite in the app; never holds secrets, which go to the keychain (ADR 0016). */
export interface Settings {
  assistant: "none" | "ollama" | "anthropic" | "openai" | "google";
  assistantModel: string | null;
  companionHidden: boolean;
  /** AI assistance: the helper and every assistant; off hides them all (STU-0413). On unless the lecturer turns it off. */
  aiAssistance: boolean;
  /** Tutors in a window of Studio's own (STU-0419); off by default, when Tutors opens in the web browser. */
  tutorsWindow: boolean;
  /** Studio's home folder: where its folder chooser starts, for new courses and everything else (STU-0421); null until set. */
  homeFolder: string | null;
  /** Whether the lecturer finished or skipped the first-install welcome (STU-0411). */
  welcomed: boolean;
  /** Advanced mode: file names, the Tutors .env, the rules version and the markdown editor (ADR 0024). */
  advanced: boolean;
  /** Courses the lecturer has allowed a remote assistant to read, by root path (ADR 0006). */
  remoteOptIn: string[];
  recentCourses: string[];
  /** Folders Studio searches for Tutors courses to borrow from, in the order added; only ever read (ADR 0061). */
  libraryFolders: string[];
  /** What Studio found in the library folders when it last looked, so the library shows at once (STU-0328); null until it has looked. */
  libraryFound: RememberedLibrary | null;
  /** The Netlify site each course was last published as, by root path (STU-0113). */
  publishedSites: Record<string, string>;
  /** Each course's files and items at its last publish, by root path, to say what changed since (feature 8). */
  lastPublished: Record<string, LastPublish>;
  /** Which of each course's judged questions the AI tutor got right when they were last asked, by the course's folder (STU-0597). */
  tutorRuns: Record<string, TutorRun>;
  /** Light or dark, dyslexia mode and low-vision help (ADR 0020). */
  appearance: Appearance;
  /** Values the lecturer set for the Tutors .env's non-secret variables, by name; secret ones are in the keychain. */
  /** The lecturer's copy of the Tutors repository, where Studio runs the reader for a live course (ADR 0042); null until chosen. */
  tutorsFolder: string | null;
  /** The folder Studio made the Studio guide in, opened as it is next time (STU-0358, ADR 0072); null until made. */
  guideFolder: string | null;
  /** Whether the lecturer turned on usage counts (issue #53, ADR 0037). Off until they do. */
  usageCounting: boolean;
  /** How often each counted event happened, by name; numbers only. */
  usageCounts: Record<string, number>;
  /** When Studio last asked for a newer version (ISO time), so it asks at most once a day (STU-0179). */
  lastUpdateCheck: string | null;
  /** Stable or Beta (ADR 0046). */
  updateChannel: UpdateChannel;
  /** Keep Studio up to date: download in the background and install when Studio closes. Off by default. */
  keepUpToDate: boolean;
}

export const defaultSettings: Settings = {
  assistant: "none",
  assistantModel: null,
  companionHidden: false,
  aiAssistance: true,
  welcomed: false,
  tutorsWindow: false,
  homeFolder: null,
  advanced: false,
  remoteOptIn: [],
  recentCourses: [],
  libraryFolders: [],
  libraryFound: null,
  publishedSites: {},
  lastPublished: {},
  tutorRuns: {},
  appearance: defaultAppearance,
  tutorsFolder: null,
  guideFolder: null,
  usageCounting: false,
  usageCounts: {},
  lastUpdateCheck: null,
  updateChannel: "stable",
  keepUpToDate: false,
};

export interface SettingsPort {
  get<K extends keyof Settings>(key: K): Promise<Settings[K]>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
}
