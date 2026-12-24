// What the week, item and course-home view (NodeDetail.svelte) is given: the node, its plans, and the steps behind each panel.
import type { CourseSettings } from "../../domain/course-settings.ts";
import type { Enrollment } from "../../domain/enrollment.ts";
import type { MapNode, WeekState } from "../../domain/course-map.ts";
import type { Finding } from "../../domain/finding.ts";
import type { Plan } from "../../domain/plan.ts";
import type { ArrangePlan, AuthoringPort, Explanation, ItemPlan, MaterialPlan, PageEntry } from "../../application/ports/authoring.ts";
import type { DroppedFile } from "../../domain/material.ts";
import type { ArrangeAction } from "../../domain/arrange.ts";
import type { Term } from "../../domain/term.ts";
import type { WeekEngagement } from "../../application/ports/engagement.ts";
import type { Coverage, Outcome, OutcomeDraft } from "../../domain/outcomes.ts";
import type { CardPicture, CourseDetails } from "../../domain/course-details.ts";
import type { CardVideo } from "../../domain/card-video.ts";
import type { LabChange, LabStep } from "../../domain/lab-steps.ts";
import type { Library } from "../../domain/library.ts";
import type { BorrowPick } from "../../domain/borrow.ts";
import type { BorrowPlan } from "../../application/use-cases/borrow.ts";
import type { CardPlan } from "../../application/use-cases/tutors-cards.ts";
import type { CardEntry, CardsRead } from "../../domain/tutors-cards.ts";

/** The Tutors cards (ADR 0080, STU-0500): searched from a topic, and added to it as a link. */
export type TopicCards = {
  /** The harvest, read the first time it is wanted. */
  read: () => Promise<CardsRead>;
  /** The plan that puts a card into a topic of the open course as a link. */
  plan: (topic: string, entry: CardEntry) => Promise<CardPlan>;
};

/** The library, searched by name from inside a week (STU-0445 to STU-0448); what is found is copied in through a plan. */
export type WeekLibrary = {
  /** The library folders; none means there is nothing to search yet. */
  folders: () => Promise<string[]>;
  /** What Studio found when it last looked through them; null when it never has. */
  remembered: () => Promise<Library | null>;
  /** Looks through every library folder now, saying how far it has got. */
  look: (progress: (line: string) => void) => Promise<Library>;
  /** The plan that copies picks into this course (ADR 0070). */
  plan: (picks: BorrowPick[]) => Promise<BorrowPlan>;
  /** Copies and saves it at once, as Changes records it (STU-0460); false when nothing changed. */
  apply: (plan: Plan) => Promise<boolean>;
  /** The Tutors cards (ADR 0080); absent where Studio has none to offer. */
  cards?: TopicCards;
};

/** Reordering, moving, renaming, hiding and removing (STU-0095 to STU-0103): each asks for a plan, shown before anything changes. */
export type NodeArrange = {
  root: MapNode;
  places: { path: string; title: string }[];
  proposal: { summary: string; notes: string[] } | null;
  onArrange: (action: ArrangeAction) => void;
  onAccept: () => void;
  onCancel: () => void;
  /** Shows any other plan in the same box: course details and card pictures (STU-0104 to STU-0108). */
  onPropose: (planned: Promise<ArrangePlan>) => void | Promise<void>;
  details: () => Promise<CourseDetails>;
  planDetails: (wanted: { title: string; credits: string; start: string | null }) => Promise<ArrangePlan>;
  /** The course's links and settings (STU-0535 to STU-0538); absent, they aren't offered. */
  settings?: () => Promise<CourseSettings>;
  planSettings?: (wanted: CourseSettings) => Promise<ArrangePlan>;
  /** Who may see the course (STU-0540 to STU-0543), offered in Advanced mode only; absent, it isn't offered. */
  enrollment?: () => Promise<Enrollment>;
  planEnrollment?: (wanted: Enrollment) => Promise<ArrangePlan>;
  cardPicture: (folder: string) => Promise<CardPicture>;
  /** The cards inside a folder, drawn on its list (STU-0492); absent, the list shows each kind's usual icon. */
  cardPictures?: (folder: string) => Promise<Record<string, CardPicture>>;
  planPicture: (folder: string, file: DroppedFile) => Promise<ArrangePlan>;
  /** Takes a card's picture or icon away (STU-0369); without it the card offers only a new picture. */
  planPictureRemoval?: (folder: string) => Promise<ArrangePlan>;
  /** Plans an Iconify icon on a folder's card (STU-0493); absent, the card offers only a picture. */
  planIcon?: (folder: string, icon: string, colour?: string) => Promise<ArrangePlan>;
  /** The video on a lecture's, lab's or topic's card (STU-0523 to STU-0525); absent, no video is offered. */
  cardVideo?: (folder: string) => Promise<CardVideo | null>;
  planVideo?: (folder: string, address: string, start: string, end: string) => Promise<ArrangePlan>;
  planVideoRemoval?: (folder: string) => Promise<ArrangePlan>;
  /** An item's own upload, by what its kind takes (STU-0341 to STU-0347): its plan is shown in the same box. */
  planUpload?: (item: string, files: DroppedFile[]) => Promise<ArrangePlan>;
  /** The lab builder (feature 10): a lab's steps, and the plan for a change to them. */
  labSteps?: (lab: string) => Promise<LabStep[]>;
  planLabStep?: (lab: string, change: LabChange) => Promise<ArrangePlan>;
  /** The assistant that proposes (feature 13): a lab drafted from notes, a week's titles and order, each as a plan. */
  planLabDraft?: (lab: string, notes: string) => Promise<ArrangePlan>;
  planWeekSuggestion?: (week: string) => Promise<ArrangePlan>;
  /** What the AI tutor may do, on the course and at each place (STU-0576 to STU-0582), each change a plan. */
  tutor?: {
    read: AuthoringPort["tutor"];
    plan: AuthoringPort["planTutor"];
    planLimit: AuthoringPort["planTutorLimit"];
    /** Asks the tutor as a student would (STU-0586); absent, it can't be tried here. */
    ask?: AuthoringPort["askTutor"];
    /** Keeps what the lecturer says of a reply (STU-0594); on the course home, the kept questions are asked again (STU-0596). */
    judge?: AuthoringPort["planTutorCase"];
    cases?: { read: AuthoringPort["tutorCases"]; remove: AuthoringPort["planTutorCaseRemoval"]; run: AuthoringPort["runTutorCases"] };
  };
  /** Learning outcomes (STU-0187 to STU-0192): the list and map on the course, the tags on an item, each change a plan. */
  outcomes?: {
    list: () => Promise<Outcome[]>;
    coverage: () => Promise<Coverage | null>;
    tagged: (item: string) => Promise<string[]>;
    plan: (drafts: OutcomeDraft[]) => Promise<ArrangePlan>;
    tag: (item: string, ids: string[]) => Promise<ArrangePlan>;
    /** With an assistant chosen: outcomes from a module description, and which a week's items serve (STU-0194, STU-0195). */
    draft?: (description: string) => Promise<ArrangePlan>;
    suggestServes?: (week: string) => Promise<ArrangePlan>;
  };
  /** The term (STU-0196 to STU-0198): today's week on the course home, a week's release date, and showing a due week, each change a plan. */
  term?: {
    read: () => Promise<Term | null>;
    /** The top-level weeks and units hidden from students (STU-0218). */
    hidden: () => Promise<string[]>;
    planRelease: (folder: string, date: string | null) => Promise<ArrangePlan>;
    planShowDue: (folder: string) => Promise<ArrangePlan>;
  };
};

export interface NodeDetailProps {
  node: MapNode;
  /** On a week: the library, searched by name, whose finds are added to the week (STU-0445); absent where there is no library. */
  library?: WeekLibrary;
  pending: Plan | null;
  onFix: (finding: Finding) => void;
  onAccept: () => void;
  onCancel: () => void;
  /** Opens the quiz designer: on a new quiz in this folder, or on this quiz folder's quiz. */
  onQuiz?: (folder: string) => void;
  /** Plans dropped material for this folder (a topic, or the course); without it there is no drop zone. */
  onMaterial?: (folder: string, files: DroppedFile[]) => Promise<MaterialPlan>;
  onAcceptMaterial?: (plan: Plan) => void;
  /** Plans a new item named in the lecturer's words (a lab in a week, a week in the course); without it there is no form. */
  onItem?: (folder: string, word: string, title: string, address: string) => Promise<ItemPlan>;
  /** For a folder Tutors leaves out: where it sits ("week" or "course"), and how to plan making it visible by its plain name. */
  visible?: { scope: "week" | "course"; plan: (folder: string, word: string) => Promise<ItemPlan> };
  /** The chosen assistant's name ("Claude"), and how to ask it to explain a finding; absent when none is chosen. */
  assistant?: { name: string; explain: (finding: Finding) => Promise<Explanation> };
  /** Advanced mode's extras: file names, and editing a page's markdown. */
  showFileNames?: boolean;
  onEdit?: (path: string) => void;
  /** The pages in this folder, and how to write one in plain language (ADR 0026). */
  pages?: PageEntry[];
  /** The other files directly in this folder, each removable to the bin (STU-0368). */
  files?: string[];
  /** Pages saved in this sitting, marked "Saved just now". */
  savedNow?: string[];
  onWrite?: (path: string) => void;
  /** The week this item sits in, to go back to. */
  parent?: { path: string; title: string; kind?: string | null } | null;
  onSelect?: (path: string) => void;
  /** Files from My files to plan as dropped here, and putting a file left in the tray in a week (feature 5). */
  incoming?: DroppedFile[] | null;
  onPlace?: (week: string, file: DroppedFile) => void;
  /** Each week's state, for the course home (feature 9). */
  weekStates?: Record<string, WeekState>;
  /** The weeks changed since the course was last published, marked so on the course home (STU-0139). */
  weeksChanged?: string[];
  /** How students used each week, counts only; null or left out shows nothing (STU-0200, STU-0201). */
  engagement?: Record<string, WeekEngagement> | null;
  /** Reordering, moving, renaming, hiding and removing (STU-0095 to STU-0103): each asks for a plan, shown here before anything changes. */
  arrange?: NodeArrange;
  /** Next year's course from this one, opened once made (STU-0199); answers why not, or null. */
  onRollOver?: (answers: { name: string; start: string | null }) => Promise<string | null>;
}
