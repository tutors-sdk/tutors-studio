/**
 * The welcome a lecturer sees the first time Studio opens (ADR 0077): how they like to work, whether they want AI
 * assistance, and how Studio looks. Every choice is one Settings already holds, so each can be changed there later.
 * Pure: the words and the rules; the preferences port keeps the choices.
 */

/** Which assistant the welcome may choose: none yet, a model on this computer, or Claude. */
export type WelcomeAssistant = "none" | "ollama" | "anthropic";

export interface WelcomeChoices {
  /** A power user works in Advanced mode (ADR 0024). */
  powerUser: boolean;
  /** AI assistance: the helper in the corner and every assistant. Off hides them all (STU-0413). */
  ai: boolean;
  /** The assistant, when AI assistance is on. */
  assistant: WelcomeAssistant;
  /** Tutors in a window of Studio's own; off opens it in the web browser (STU-0419). */
  tutorsWindow: boolean;
  /** Studio's home folder, chosen in the welcome; null leaves it unset (STU-0421). */
  home: string | null;
}

/** What the welcome starts with, and what Skip keeps: the basics, AI assistance on, no assistant chosen yet. */
export const defaultWelcome: WelcomeChoices = { powerUser: false, ai: true, assistant: "none", tutorsWindow: false, home: null };

/**
 * Whether Studio opens on the welcome (STU-0411): only on a first install. A lecturer who finished or skipped it,
 * or who already has courses in Studio's list from before the welcome existed, goes straight to the start screen.
 */
export const needsWelcome = (state: { welcomed: boolean; courses: number }): boolean => !state.welcomed && state.courses === 0;

/** The steps of the welcome, in order. */
export const welcomeSteps = ["work", "ai", "look"] as const;
export type WelcomeStep = (typeof welcomeSteps)[number];

/** The words of the welcome, kept here so the steps and the screen say the same thing. */
export const WELCOME = {
  title: "Welcome to Tutors Studio",
  lead: "Three quick questions to set Studio up the way you like. You can change every answer later in Settings.",
  work: {
    heading: "How do you like to work?",
    simple: "Keep it simple",
    simpleAbout: "Studio talks about topics, talks and labs, and keeps file names and technical settings out of the way.",
    power: "I'm a power user",
    powerAbout: "Turns on Advanced mode: a markdown editor, file names, technical settings and the command line. For people comfortable with technology.",
  },
  ai: {
    heading: "Would you like AI assistance?",
    on: "Yes, help me with AI",
    onAbout: "The helper in the corner suggests what to do next and answers questions, and an assistant can explain a course's problems in plainer words.",
    off: "No AI, thanks",
    offAbout: "Studio hides the helper and every assistant. Everything else works the same.",
    which: "Which assistant?",
    none: "Decide later",
    ollama: "A model on this computer",
    ollamaAbout: "Free and private: nothing leaves this computer. Needs Ollama, which Settings helps you install.",
    anthropic: "Claude",
    anthropicAbout: "Needs an API key from the Claude Console; each answer costs a little on that account. Add the key in Settings.",
  },
  look: {
    heading: "How should Studio look?",
    tutors: "Where should Tutors open?",
  },
  skip: "Skip for now",
  next: "Next",
  back: "Back",
  done: "Start using Studio",
  later: "You can change any of this in Settings.",
} as const;

/** Said in Settings beside the AI assistance switch (STU-0414). */
export const AI_ABOUT = "The helper in the corner and every assistant. Turn it off and Studio hides them all; everything else works the same.";

/** Beside the switch for Tutors in a window of Studio's own, in the welcome and in Settings (STU-0419, STU-0420). */
export const TUTORS_WINDOW = {
  label: "Show Tutors in a window inside Studio",
  about:
    "Off, Studio opens Tutors in your web browser. On, it opens in a window of Studio's own, which lists your library and the Studio guide and reloads as you change a course.",
} as const;

/** Studio's home folder, on the start screen and in the welcome (STU-0421, STU-0422). */
export const HOME_WORDS = {
  heading: "Home folder",
  about: "Where your courses live. A new course is made here, in a folder named after it, and Studio's folder chooser starts here.",
  none: "No home folder yet: Studio's chooser starts where you last chose a folder.",
  set: "Set home",
  change: "Change home",
  chooser: "Choose Studio's home folder, where your courses live",
} as const;

/** What the start screen says of the home folder (STU-0421). */
export const homeLine = (home: string | null): string => (home === null ? HOME_WORDS.none : `Home: ${home}`);

/** Where Studio's folder chooser starts (STU-0423): the home folder when one is set, else beside the folder last chosen. */
export const chooserStart = (home: string | null, lastChosen: string | undefined): string | undefined => home ?? lastChosen;
