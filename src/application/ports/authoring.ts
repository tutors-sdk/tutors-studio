import type { WeekEngagement } from "./engagement.ts";
import type { WeekState } from "../../domain/course-map.ts";
import type { LabChange, LabStep } from "../../domain/lab-steps.ts";
import type { MapNode } from "../../domain/course-map.ts";
import type { Finding } from "../../domain/finding.ts";
import type { Plan } from "../../domain/plan.ts";
import type { ArrangeAction } from "../../domain/arrange.ts";
import type { CardPicture, CourseDetails } from "../../domain/course-details.ts";
import type { CourseSettings } from "../../domain/course-settings.ts";
import type { Enrollment } from "../../domain/enrollment.ts";
import type { Failure } from "./publishing.ts";
import type { TutorCase, TutorCasesRun, TutorVerdict } from "../../domain/tutor-cases.ts";
import type { TutorReply } from "../../domain/tutor-trial.ts";
import type { TutorDepth, TutorHints, TutorLevel, TutorLimit, TutorPolicy, TutorWish } from "../../domain/tutor-limits.ts";
import type { Coverage, Outcome, OutcomeDraft } from "../../domain/outcomes.ts";
import type { Term } from "../../domain/term.ts";
import type { QuizForm } from "../../domain/quiz.ts";
import type { CardVideo } from "../../domain/card-video.ts";
import type { DroppedFile, TrayFile } from "../../domain/material.ts";
import type { Attachment } from "../../domain/attachments.ts";
import type { CardPage } from "../../domain/card-page.ts";
import type { GuideWeek } from "../../domain/guided.ts";

export interface CourseView {
  map: MapNode;
  findings: Finding[];
}

/** A quiz opened in the designer: the page it came from (null for a new quiz) and what the form leaves out. */
export interface OpenedQuiz {
  page: string | null;
  form: QuizForm;
  /** One sentence per question the reader already leaves out; saving the form drops them from the page. */
  leftOut: string[];
}

/** Where a designer's quiz goes: a new quiz folder inside a topic, or back over the page it was opened from. */
export type QuizTarget = { newIn: string } | { page: string };

export type QuizPlan = { ok: true; plan: Plan } | { ok: false; message: string };

/** What dropped material would become: the plan that places it (null when nothing can be placed), each item, and the tray. */
export interface MaterialPlan {
  plan: Plan | null;
  placed: { title: string; label: string; folder: string }[];
  tray: (TrayFile & { message: string })[];
}

/** A page opened in the markdown editor, with the text it had then, so a save can tell if it changed underneath (ADR 0025). */
/** A page in a folder: `written` is false while it still holds the starter text it was made with. */
export interface PageEntry {
  path: string;
  written: boolean;
  /** Tutors reads this page only as its folder's card: a title and the line under it (STU-0474). */
  card?: boolean;
}

export interface OpenedPage {
  path: string;
  markdown: string;
  /** Why the page can't be written plainly without losing part of it, or null when it can (ADR 0026). */
  plainProblem: string | null;
  /** The page read as its folder's card, when Tutors shows it only as a card (STU-0470); absent for a page students read. */
  card?: CardPage;
}

/** The plan that adds an item a lecturer named in their own words, and the folder it makes; or the sentence that says what to change first. */
export type ItemPlan = { ok: true; plan: Plan; folder: string } | { ok: false; message: string };

export type PagePlan = { ok: true; plan: Plan } | { ok: false; message: string };

/** A file attached to a page while it is being written: saved with the page, linked from its text (ADR 0040). */
export type AttachResult = { ok: true; attachment: Attachment } | { ok: false; message: string };

export type ApplyResult = { ok: true } | { ok: false; blockedBy: string; reason: string };

/** One change Studio applied to the open course, as the history lists it. */
export interface HistoryEntry {
  id: string;
  summary: string;
  /** When it was applied, as an ISO time. */
  at: string;
  /** True once it has been put back. */
  undone: boolean;
}

export type UndoPlan = { ok: true; plan: Plan } | { ok: false; message: string };

/** A plan that arranges the course, the sentences to read before accepting it, and where to look once it applies. */
export type ArrangePlan = { ok: true; plan: Plan; notes: string[]; select: string } | { ok: false; message: string };

/** What the AI tutor said to a lecturer trying it, or why it couldn't be asked (ADR 0087). */
export type TutorTrial = { ok: true; reply: TutorReply } | Failure;

/** The AI tutor at one place, as the lecturer sets it (ADR 0086). */
export type TutorView =
  | { state: "off"; levels: TutorLevel[] }
  | { state: "unreadable"; levels: TutorLevel[]; message: string }
  | {
      state: "on";
      levels: TutorLevel[];
      policy: TutorPolicy;
      /** What it comes to here, as the platform works it out. */
      limit: TutorLimit;
      /** What it would be with nothing set here: the most this place can allow. */
      above: TutorLimit;
      /** What is set here and nowhere else. */
      own: { hints?: TutorHints; depth?: TutorDepth };
      /** For a lab: its steps, and which hold a solution. */
      steps: { file: string; title: string; solution: boolean }[];
    };

/**
 * Driving port: everything a lecturer can do, as one facade. The UI, the headless CLI and (later) the
 * MCP server all call this, so a journey one of them drives is the journey the others drive.
 */
export interface AuthoringPort {
  /** Reads and checks the open course. */
  refresh(): Promise<CourseView>;
  /** The plan that would fix a finding, or null when the rules suggest no safe fix. Nothing is written. */
  planFix(finding: Finding): Plan | null;
  /** One plan with every safe fix the rules offer, renames deepest folder first so none moves another's path; null when there are none. */
  planFixAll(): Promise<Plan | null>;
  /** Applies an accepted plan, all of it or none of it, and records it in the history. */
  apply(plan: Plan): Promise<ApplyResult>;
  /** Every change applied since the course was opened, newest first. */
  history(): HistoryEntry[];
  /**
   * The plan that puts a change back, or why it can't be: a file it wrote has changed since, or a folder it
   * moved has moved again. A file the change added goes to the bin, never deleted. Nothing is written.
   */
  planUndo(id: string): Promise<UndoPlan>;
  /**
   * The plan that reorders, moves, retitles, hides, removes or restores an item, from course-rules' own
   * planners, so every name and file stays one Tutors accepts; or the rules' sentence for why not. A
   * removed item goes to the bin, never deleted. Nothing is written.
   */
  planArrange(action: ArrangeAction): Promise<ArrangePlan>;
  /** The course's title, credits and start date, and how many weeks a calendar would date. Reads only. */
  courseDetails(): Promise<CourseDetails>;
  /** The plan that changes the course's title, credits or start date; only what differs is written (STU-0104, STU-0105). */
  planDetails(wanted: { title: string; credits: string; start: string | null }): Promise<ArrangePlan>;
  /** The course's links and settings in properties.yaml (STU-0535). Reads only. */
  courseSettings(): Promise<CourseSettings>;
  /** The plan that writes the course's links and settings, or why it can't (STU-0535 to STU-0538). */
  planSettings(wanted: CourseSettings): Promise<ArrangePlan>;
  /** Who may see the course: sign-in, the catalogue and the people enrollment.yaml lists (STU-0540). Reads only. */
  courseEnrollment(): Promise<Enrollment>;
  /** The plan that sets who may see the course, or why it can't (STU-0541 to STU-0543). */
  planEnrollment(wanted: Enrollment): Promise<ArrangePlan>;
  /** What the AI tutor may do at a place ("" for the course), and what set it; null where Studio has no platform to ask (STU-0582). Reads only. */
  tutor(path: string): Promise<TutorView | null>;
  /** The plan that turns the AI tutor on for the course at a level, changes that, or with null takes it away (STU-0576, STU-0577). */
  planTutor(wanted: { level: string; hints: TutorHints } | null): Promise<ArrangePlan>;
  /** The plan that narrows the tutor at a topic or item, or marks a lab's steps as solutions (STU-0578 to STU-0581). */
  planTutorLimit(path: string, wish: TutorWish): Promise<ArrangePlan>;
  /** Whether Studio can build the course and ask the tutor here: not in a plain browser. */
  readonly canTryTutor: boolean;
  /**
   * What the tutor says to a question asked at a place, and at a lab's step when one is named by its file, or why
   * it couldn't be asked (STU-0586 to STU-0592). Builds the course when it changed; keeps nothing.
   */
  askTutor(path: string, step: string | null, question: string, progress?: (step: string) => void): Promise<TutorTrial>;
  /** The questions the lecturer has judged, or why ai-golden.yaml can't be read (STU-0594, STU-0601). Reads only. */
  tutorCases(): Promise<{ ok: true; cases: TutorCase[] } | { ok: false; message: string }>;
  /** The plan that keeps what the lecturer said of a reply, and the one that stops keeping it, by its key (STU-0594, STU-0595, STU-0600). */
  planTutorCase(path: string, step: string | null, question: string, reply: TutorReply, verdict: TutorVerdict): Promise<ArrangePlan>;
  planTutorCaseRemoval(key: string): Promise<ArrangePlan>;
  /** Asks every judged question again, and says what the tutor gets wrong now and didn't last time (STU-0596, STU-0597). */
  runTutorCases(progress?: (step: string) => void): Promise<({ ok: true } & TutorCasesRun) | Failure>;
  /** The course's learning outcomes, from outcomes.yaml; none when it has none (STU-0187). Reads only. */
  outcomes(): Promise<Outcome[]>;
  /** The outcomes an item names in its card's page. Reads only. */
  itemOutcomes(item: string): Promise<string[]>;
  /** The plan that writes the course's outcomes as the lecturer left them, or what to change first (STU-0187). */
  planOutcomes(drafts: readonly OutcomeDraft[]): Promise<ArrangePlan>;
  /** The plan that tags an item with the outcomes it serves: one line in its card's page (STU-0188). */
  planTag(item: string, ids: readonly string[]): Promise<ArrangePlan>;
  /** The plan that adds the outcomes the chosen assistant suggests from a module description (STU-0194). */
  planOutcomeDraft(description: string): Promise<ArrangePlan>;
  /** The plan that tags a week's items with the outcomes the chosen assistant suggests each serves (STU-0195). */
  planServesSuggestion(week: string): Promise<ArrangePlan>;
  /** The coverage map and its flags, or null for a course with no outcomes (STU-0189 to STU-0192). Reads only. */
  coverage(): Promise<Coverage | null>;
  /** Today's teaching week, what is hidden and what is due out; null for a course with no calendar (STU-0196). Reads only. */
  term(): Promise<Term | null>;
  /** The top-level weeks and units hidden from students, by folder (STU-0218). Reads only. */
  hiddenFromStudents(): Promise<string[]>;
  /** The plan that hides a top-level week until a day, or takes its date away (STU-0197). */
  planRelease(folder: string, date: string | null): Promise<ArrangePlan>;
  /** The plan that shows a week whose release date has come (STU-0198). */
  planShowDue(folder: string): Promise<ArrangePlan>;
  /** Each week's engagement by its folder; null while no engagement adapter is bound or it has none (STU-0200, STU-0201). */
  engagement(): Promise<Record<string, WeekEngagement> | null>;
  /** A lab's steps, in the order students see them (feature 10). Reads only. */
  labSteps(lab: string): Promise<LabStep[]>;
  /** The plan that adds, moves, retitles or removes a lab step, or shows a chosen picture in one (STU-0123 to STU-0126). */
  planLabStep(lab: string, change: LabChange): Promise<ArrangePlan>;
  /** The plan that adds the steps the chosen assistant drafts from the lecturer's notes (STU-0136). */
  planLabDraft(lab: string, notes: string): Promise<ArrangePlan>;
  /** The plan that gives a week the titles and order the chosen assistant suggests (STU-0137). */
  planWeekSuggestion(week: string): Promise<ArrangePlan>;
  /** What a folder's card shows: a picture by its name, an icon, or the usual icon for its kind (STU-0108). Reads only. */
  cardPicture(folder: string): Promise<CardPicture>;
  /** What the card of each folder inside `folder` shows, by its path, with pictures to draw (STU-0492). Reads only. */
  cardPictures(folder: string): Promise<Record<string, CardPicture>>;
  /** The plan that makes a chosen file a folder's card picture, or why it can't be (STU-0106, STU-0107). */
  planPicture(folder: string, file: DroppedFile): Promise<ArrangePlan>;
  /** The plan that takes a card's picture or icon away so it shows the usual icon, or why there is none (STU-0369, STU-0370). */
  planPictureRemoval(folder: string): Promise<ArrangePlan>;
  /** The plan that shows an Iconify icon on a folder's card instead of a picture, or why it can't (STU-0493). */
  planIcon(folder: string, icon: string, colour?: string): Promise<ArrangePlan>;
  /** The video on a folder's card, or null for none (STU-0523). Reads only. */
  cardVideo(folder: string): Promise<CardVideo | null>;
  /** The plan that plays a video, or part of one, on a lecture's, lab's or topic's card, or why it can't (STU-0523, STU-0524). */
  planVideo(folder: string, address: string, start?: string, end?: string): Promise<ArrangePlan>;
  /** The plan that takes a card's video off, or why there is none (STU-0525). */
  planVideoRemoval(folder: string): Promise<ArrangePlan>;
  /** The quiz in a quiz folder, read into the designer's form. Reads only. */
  openQuiz(folder: string): Promise<OpenedQuiz>;
  /** The plan that saves a designer's quiz, or the sentence that says what to change first. Nothing is written. */
  planQuiz(target: QuizTarget, form: QuizForm): Promise<QuizPlan>;
  /**
   * The plan that places dropped material: on a topic, every file Studio recognises goes into that topic;
   * on the course root ("" ), each goes to the topic for the week its name gives. The rest stays in the
   * tray. Nothing is written.
   */
  planMaterial(folder: string, dropped: DroppedFile[]): Promise<MaterialPlan>;
  /**
   * The plan that adds a new item by its plain name ("Lecture", "Lab", "Week"): Studio names the folder
   * Tutors reads (talk-02-intro) and writes its starting files. `address` is the web address a link or
   * code repository needs. Nothing is written.
   */
  planItem(folder: string, word: string, title: string, address?: string): Promise<ItemPlan>;
  /**
   * The plan that makes a folder students can't see into something they can, by its plain name ("Lab",
   * "Lecture", "Week"): Studio renames the folder to the kind Tutors reads, keeps everything inside it,
   * and adds only what that kind still needs. Nothing is written.
   */
  planVisible(folder: string, word: string): Promise<ItemPlan>;
  /** The markdown pages directly inside a folder, by name, each with whether the lecturer has written it yet. Reads only. */
  pages(folder: string): Promise<PageEntry[]>;
  /** Every file in the course's bin, by path (links counted as files). Reads only. */
  binContents(): Promise<string[]>;
  /**
   * The plan that empties the bin: deletes everything in it, files first, and nothing outside it. The one plan that
   * can't be put back, so its note says so (ADR 0074, STU-0384, STU-0385). Nothing is written.
   */
  planEmptyBin(): Promise<ArrangePlan>;
  /**
   * The plan that renames each lab in a lab-… folder to Tutors' book-…, so the reader opens it from its card
   * (STU-0457); not ok when the course has none. Nothing is written.
   */
  planLabNames(): Promise<ArrangePlan>;
  /** The files directly inside a folder that are not pages, by path, each removable to the bin (STU-0368). Reads only. */
  files(folder: string): Promise<string[]>;
  /** Each week's state for the course home: empty, with pages still to write, or written (feature 9). Reads only. */
  weekStates(): Promise<Record<string, WeekState>>;
  /** Calls back when files in the course change on disk, by Studio or another app (feature 9); returns the way to stop. */
  watch(onChange: () => void): () => void;
  /** A page's markdown, for the editor. Reads only. */
  openPage(path: string): Promise<OpenedPage>;
  /** The page's markdown as HTML for the editor's preview, with raw HTML left out. */
  renderPage(markdown: string): string;
  /**
   * A file attached to a note or a lab step: where it will be saved, in the page's archives/ folder (zipped
   * when Tutors doesn't publish its type), and the link the page shows for it; or why it can't be attached
   * to this page. `pending` are the attachments not saved yet. Nothing is written (STU-0158, STU-0159).
   */
  attach(page: string, file: DroppedFile, pending?: readonly Attachment[]): Promise<AttachResult>;
  /**
   * The plan that saves an edited page, with each attachment the saved text still links, or the sentence
   * that says why it can't be saved. Nothing is written.
   */
  planPage(opened: OpenedPage, markdown: string, attachments?: readonly Attachment[]): Promise<PagePlan>;
  /**
   * The plan that saves a card page with this title and summary, keeping the settings at its top (STU-0471). Its other
   * writing moves into a new note beside it when `moveRest` and the folder can hold one (STU-0472), else stays in the
   * file as it was (STU-0473). Nothing is written.
   */
  planCard(opened: OpenedPage, title: string, summary: string, moveRest: boolean): Promise<PagePlan>;
  /**
   * The plan that puts files a lecturer uploaded into an item, by what its kind takes: slides into a talk,
   * steps and their files into a lab, a reading into a note, a zip into an archive; or why it can't
   * (ADR 0071, STU-0341 to STU-0346). Whatever the upload replaces goes to the bin. Nothing is written.
   */
  planUpload(item: string, files: DroppedFile[]): Promise<ArrangePlan>;
  /** The guide's track through the course: its weeks in order, each named or not, with its items and which have material (STU-0349). Reads only. */
  guide(): Promise<GuideWeek[]>;
  /** A plainer explanation of a finding: the assistant's when one is bound and can answer, else the rule's own message. */
  explain(finding: Finding): Promise<Explanation>;
}

export interface Explanation {
  text: string;
  /** Who wrote the text: the assistant, or @tutors/course-rules. */
  by: "assistant" | "rules";
  /** Why the chosen assistant didn't answer, when it didn't; empty otherwise. */
  problem: string;
}
