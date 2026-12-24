/**
 * The composition root: the only place an adapter is named (ADR 0002). Inside Tauri the course is on
 * disk behind Studio's Rust commands; in a plain browser (`pnpm dev`) a small sample course in memory
 * stands in, so the UI can be worked on without a desktop build.
 */
import { chooserStart } from "./domain/welcome.ts";
import { courseParent } from "./application/use-cases/course-place.ts";
import { mount } from "svelte";
import "./ui/paper-tokens.css";
import "./ui/studio-base.css";
import App from "./ui/App.svelte";
import type { AuthoringPort } from "./application/ports/authoring.ts";
import type { FileSystemPort } from "./application/ports/file-system.ts";
import { createAuthoring } from "./application/use-cases/authoring.ts";
import { createNewCourse } from "./application/use-cases/new-course.ts";
import { platformLimits } from "./adapters/tutor/platform/platform-limits.ts";
import { noEngagement } from "./adapters/engagement/none/none-engagement.ts";
import { createRollOver, type RollOverAnswers } from "./application/use-cases/term.ts";
import { checkAnswers, SAMPLE_COURSE, type CourseAnswers } from "./domain/new-course.ts";
import { courseNameOf } from "./domain/recent-courses.ts";
import { anthropicAssistant } from "./adapters/assistant/anthropic/anthropic-assistant.ts";
import { chosenAssistant, chosenTutor } from "./application/use-cases/assistant.ts";
import { oneAtATime, windowLane } from "./application/assistant-lane.ts";
import { noAssistant } from "./adapters/assistant/none/none-assistant.ts";
import { embeddedTutor } from "./adapters/tutor/embedded/embedded-tutor.ts";
import { anthropicTutorModel } from "./adapters/tutor/anthropic/anthropic-tutor-model.ts";
import { ollamaTutorModel } from "./adapters/tutor/ollama/ollama-tutor-model.ts";
import { ollamaAssistant, ollamaModels } from "./adapters/assistant/ollama/ollama-assistant.ts";
import { createCompanion, type CompanionPort } from "./application/companion/companion.ts";
import { MemoryFileSystem } from "./adapters/fs/memory/memory-fs.ts";
import { courseRules } from "./adapters/rules/course-rules/course-rules-adapter.ts";
import { markdownItPages } from "./adapters/markdown/markdown-it/markdown-it-pages.ts";
import { LocalTelemetry } from "./adapters/telemetry/local/local-telemetry.ts";
import { bundledGuide } from "./adapters/guide/bundled/bundled-guide.ts";
import { createGuideCourse, openGuide } from "./application/use-cases/guide-course.ts";
import { GUIDE_NAME } from "./domain/guide.ts";
import { sampleCourse, sampleMaterial } from "./adapters/fs/memory/sample-course.ts";
import { createLoadedCourse, planLoadedCourse, readLoadedFolder, zippedCourseIn, type LoadAnswers } from "./application/use-cases/load-course.ts";
import type { DroppedFile } from "./domain/material.ts";
import { MemorySecrets } from "./adapters/secrets/memory/memory-secrets.ts";
import { LocalStorageSettings } from "./adapters/settings/local-storage/local-storage-settings.ts";
import type { SecretsPort } from "./application/ports/secrets.ts";
import { createPreferences } from "./application/use-cases/preferences.ts";
import { appearanceAttributes } from "./domain/appearance.ts";
import type { PublishingPort } from "./application/ports/publishing.ts";
import { createPublishing } from "./application/use-cases/publishing.ts";
import { createLiveTutors } from "./application/use-cases/live-tutors.ts";
import { createAgentDesk, type AgentDesk } from "./application/use-cases/agent-desk.ts";
import type { LiveTutorsPort } from "./application/ports/live-tutors.ts";
import type { HandOffPort } from "./application/ports/hand-off.ts";
import { createHandOff } from "./application/use-cases/hand-off.ts";
import { createMyFiles } from "./application/use-cases/my-files.ts";
import { createLibrary, routedLibrary } from "./application/use-cases/library.ts";
import { showLibraryInTutors } from "./application/use-cases/library-tutors.ts";
import { createComposedCourse, planComposedCourse } from "./application/use-cases/compose-course.ts";
import { planShare, routedRegistry, share } from "./application/use-cases/share.ts";
import { offeredDrive } from "./application/use-cases/drive.ts";
import { googleDrive } from "./adapters/registry/google-drive/google-drive.ts";
import type { LibraryScreen } from "./ui/app-props.ts";
import type { BorrowPick } from "./domain/borrow.ts";
import { planBorrow, type BorrowPlan } from "./application/use-cases/borrow.ts";
import type { CardPlan } from "./application/use-cases/tutors-cards.ts";
import { memoryRegistry } from "./adapters/registry/memory/memory-registry.ts";
import { memoryLibrary } from "./adapters/library/memory/memory-library.ts";
import { bundledTutorsCards } from "./adapters/tutors-cards/bundled/bundled-tutors-cards.ts";
import { bundledTutorsContent } from "./adapters/tutors-content/bundled/bundled-tutors-content.ts";
import { tutorsCardUseCases } from "./application/use-cases/tutors-cards.ts";
import type { CardEntry } from "./domain/tutors-cards.ts";
import { MemorySettings } from "./adapters/settings/memory/memory-settings.ts";
import { createRecentCourses } from "./application/use-cases/recent-courses.ts";
import { createUpdates } from "./application/use-cases/updates.ts";
import { noUpdates } from "./adapters/updates/none/no-updates.ts";
import type { LastPublish } from "./domain/changes.ts";
import { createAccounts } from "./application/use-cases/accounts.ts";
import type { TutorTrialDeps } from "./application/use-cases/tutor-trial.ts";
import { countingTelemetry, createUsage } from "./application/use-cases/usage.ts";

const inTauriWindow = "__TAURI_INTERNALS__" in window;
// Secrets: the OS keychain in the app (ADR 0016), this session only in the browser preview.
const secrets: SecretsPort = inTauriWindow ? (await import("./adapters/secrets/tauri/tauri-secrets.ts")).tauriSecrets : new MemorySecrets();
// Ollama through Tauri's HTTP client in the app, which only it may reach (ADR 0028); the window's own fetch in the browser preview.
const localFetch: typeof fetch = inTauriWindow ? (await import("@tauri-apps/plugin-http")).fetch : (...args) => fetch(...args);
const settings = new LocalStorageSettings();
const updates = createUpdates(inTauriWindow ? (await import("./adapters/updates/tauri/tauri-updates.ts")).tauriUpdates() : noUpdates("preview"), {
  lastCheck: { get: () => settings.get("lastUpdateCheck"), set: (at) => settings.set("lastUpdateCheck", at) },
  channel: { get: () => settings.get("updateChannel"), set: (channel) => settings.set("updateChannel", channel) },
  keepUpToDate: { get: () => settings.get("keepUpToDate"), set: (on) => settings.set("keepUpToDate", on) },
});
// With Keep Studio up to date on, an update downloaded in the background installs as Studio closes (ADR 0046).
if (inTauriWindow) {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  void getCurrentWindow().onCloseRequested(() => updates.closing());
}
// Events stay on this computer; the ones the lecturer opted to count are counted, as numbers only (ADR 0037).
const usage = createUsage({ settings, version: () => updates.version() });
const telemetry = countingTelemetry(new LocalTelemetry(), usage);
const preferences = createPreferences({ settings, secrets, localModels: ollamaModels({ fetch: localFetch }) });
// Apply the lecturer's appearance before the first paint, so the window never flashes the default.
const initialAppearance = await preferences.appearance();
for (const [name, value] of Object.entries(appearanceAttributes(initialAppearance))) document.documentElement.setAttribute(name, value);
/** Authoring over a course; `course` names it for the assistant's read permission (ADR 0006). */
// One request to the assistant at a time across the whole window, whichever button or queue asks (STU-0437).
const assistantLane = windowLane;
const assistantFor = (course: string) =>
  oneAtATime(
    chosenAssistant({ preferences, course, providers: { anthropic: anthropicAssistant, ollama: (options) => ollamaAssistant({ ...options, fetch: localFetch }) } }),
    assistantLane,
  );
const companionFor = (course: string): CompanionPort => createCompanion({ assistant: assistantFor(course) });
/** The AI tutor, tried on a course on disk (ADR 0087): Tutors builds the course there, and one question at a time goes to the model. */
const tutorTrialFor = (courseRoot: string): TutorTrialDeps => {
  const chosen = chosenTutor({
    preferences,
    course: courseRoot,
    providers: {
      anthropic: (options) => embeddedTutor({ model: anthropicTutorModel(options), name: options.model, local: false }),
      ollama: (options) => embeddedTutor({ model: ollamaTutorModel({ ...options, fetch: localFetch }), name: options.model, local: true }),
    },
  });
  return {
    tutor: { ...chosen, ask: (question) => assistantLane.run(() => chosen.ask(question)), judge: (...asked) => assistantLane.run(() => chosen.judge(...asked)) },
    build: async () => {
      const [{ tauriProcess }, { tutorsGenBuild }] = await Promise.all([
        import("./adapters/process/tauri/tauri-process.ts"),
        import("./adapters/build/tutors-gen/tutors-gen-build.ts"),
      ]);
      return tutorsGenBuild(tauriProcess, courseRoot).build();
    },
  };
};
const authoringOver = (fs: FileSystemPort, course: string, onDisk = false): AuthoringPort =>
  createAuthoring({
    fs,
    rules: courseRules,
    assistant: assistantFor(course),
    telemetry,
    newId: () => crypto.randomUUID(),
    markdown: markdownItPages,
    // Reading Tutors' time data waits on read access upstream (ADR 0050); until then, no figures.
    engagement: noEngagement,
    tutorLimits: platformLimits,
    tutorTrial: onDisk ? tutorTrialFor(course) : undefined,
    lastTutorRun: {
      get: async () => (await settings.get("tutorRuns"))[course] ?? null,
      set: async (run) => settings.set("tutorRuns", { ...(await settings.get("tutorRuns")), [course]: run }),
    },
  });

const inTauri = "__TAURI_INTERNALS__" in window;
/** Netlify, signed in from Settings through the browser when this build carries a client id, else with a pasted token (STU-0115). */
const hosting = inTauri
  ? (await import("./adapters/hosting/netlify/netlify-hosting.ts")).netlifyHosting({ secrets, clientId: import.meta.env.VITE_NETLIFY_CLIENT_ID || undefined })
  : null;
/** Each course's files and items at its last publish, by its folder (feature 8). */
const lastPublishFor = (courseRoot: string) => ({
  get: async () => (await settings.get("lastPublished"))[courseRoot] ?? null,
  set: async (last: LastPublish) => settings.set("lastPublished", { ...(await settings.get("lastPublished")), [courseRoot]: last }),
});
/** The site each course was last published as, by its folder (STU-0113). */
const sitesFor = (courseRoot: string) => ({
  get: async () => (await settings.get("publishedSites"))[courseRoot] ?? null,
  set: async (site: string) => settings.set("publishedSites", { ...(await settings.get("publishedSites")), [courseRoot]: site }),
});
type OpenedCourse = {
  name: string;
  key: string;
  companion: CompanionPort;
  authoring: AuthoringPort;
  publishing: PublishingPort | null;
  handOff: HandOffPort | null;
  live: LiveTutorsPort | null;
  rollOver?: (answers: RollOverAnswers) => Promise<OpenedCourse | { reason: string } | null>;
  agent?: AgentDesk;
  borrow?: (picks: BorrowPick[]) => Promise<BorrowPlan>;
  cards?: (topic: string, entry: CardEntry) => Promise<CardPlan>;
};

/** Library picks copied into this course, as a plan the lecturer accepts (ADR 0070). */
const borrowInto = (course: FileSystemPort) => (picks: BorrowPick[]) => planBorrow(composeDeps, course, picks);

// The Tutors cards (ADR 0080): the harness's harvest of catalogue.tutors.dev, carried inside Studio (STU-0508).
// A card's writing is carried too, and its pictures, PDFs and archives are downloaded from its course's site on Add (ADR 0081).
const downloadBytes = async (url: string) => {
  const res = await localFetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return new Uint8Array(await res.arrayBuffer());
};
const tutorsCards = tutorsCardUseCases({
  cards: bundledTutorsCards,
  content: bundledTutorsContent(downloadBytes),
  rules: courseRules,
  newId: () => crypto.randomUUID(),
  today: () => new Date().toISOString().slice(0, 10),
});
/** A Tutors card's content copied into a topic of this course, as a plan (ADR 0081, STU-0516). */
const cardsInto = (course: FileSystemPort) => (topic: string, entry: CardEntry) => tutorsCards.plan(course, topic, entry);

/** Next year's course from this one (STU-0199): made whole in Studio's home folder, then opened. */
const rollOverFrom =
  (source: FileSystemPort) =>
  async (answers: RollOverAnswers): Promise<OpenedCourse | { reason: string } | null> => {
    const place = await coursePlace();
    if (place === null) return null;
    const made = await createRollOver({ rules: courseRules, newId: () => crypto.randomUUID(), makeFolder: place.makeFolder }, source, answers);
    if (!made.ok) return { reason: made.reason };
    return openedNew(answers.name.replace(/\s+/g, " ").trim(), made.fs, place.root());
  };

/** The course live in Tutors on this computer (ADR 0042): the generator through `run_tool`, the reader and its window through Studio's live commands. */
/** An assistant on this computer, for a course folder on disk: the lecturer's switch and the plans waiting for them (ADRs 0051, 0052). */
async function agentFor(courseRoot: string): Promise<AgentDesk> {
  const [{ tauriAgentAccess }, { tauriAgentPlans }] = await Promise.all([
    import("./adapters/agent-access/tauri/tauri-agent-access.ts"),
    import("./adapters/agent-plans/tauri/tauri-agent-plans.ts"),
  ]);
  return createAgentDesk(courseRoot, tauriAgentAccess, tauriAgentPlans);
}

async function liveFor(courseRoot: string): Promise<LiveTutorsPort> {
  const [{ tauriProcess }, { tutorsGenBuild }, { tauriLocalTutors }, { tauriInsideTutors, carriesReader }, { tauriTutorsGuide }] = await Promise.all([
    import("./adapters/process/tauri/tauri-process.ts"),
    import("./adapters/build/tutors-gen/tutors-gen-build.ts"),
    import("./adapters/local-tutors/tauri/tauri-local-tutors.ts"),
    import("./adapters/local-tutors/tauri/tauri-inside-tutors.ts"),
    import("./adapters/local-tutors/tauri/tauri-tutors-guide.ts"),
  ]);
  return createLiveTutors({
    build: tutorsGenBuild(tauriProcess, courseRoot),
    tutors: tauriLocalTutors,
    // The Tutors inside Studio is the default wherever the installer carries it (ADR 0045); elsewhere, the lecturer's own copy.
    inside: (await carriesReader()) ? tauriInsideTutors : undefined,
    // The Studio guide, listed on Tutors' home page beside the lecturer's courses (ADR 0078).
    guide: tauriTutorsGuide,
    folder: { get: () => settings.get("tutorsFolder"), set: (folder) => settings.set("tutorsFolder", folder) },
    // Only Advanced mode runs Tutors from the lecturer's own copy (STU-0309, STU-0310).
    ownAllowed: () => settings.get("advanced"),
    // The web browser unless the lecturer turned on Studio's own Tutors window in Settings (STU-0419).
    where: { inWindow: () => settings.get("tutorsWindow"), browser: openLink },
  });
}

/** Tutors on this computer with no course open (STU-0311, STU-0314): its home page, and which Tutors, in Settings. Nothing is built. */
const appTutors = inTauri ? await liveFor("") : undefined;

/** Publishing for a course folder on disk: the generator and containers through Studio's Rust `run_tool`, the Netlify token in the keychain (ADR 0019). */
async function publishingFor(fs: FileSystemPort, courseRoot: string): Promise<PublishingPort> {
  const [{ tauriProcess }, { tutorsGenBuild }, { tauriSaveCopy }] = await Promise.all([
    import("./adapters/process/tauri/tauri-process.ts"),
    import("./adapters/build/tutors-gen/tutors-gen-build.ts"),
    import("./adapters/save-copy/tauri/tauri-save-copy.ts"),
  ]);
  return createPublishing({
    fs,
    rules: courseRules,
    build: tutorsGenBuild(tauriProcess, courseRoot),
    hosting: hosting!,
    saveCopy: tauriSaveCopy,
    telemetry,
    newId: () => crypto.randomUUID(),
    sites: sitesFor(courseRoot),
    lastPublish: lastPublishFor(courseRoot),
  });
}

/** Step 9's hand-off for a course folder on disk: the computer's git through Studio's Rust `run_tool` (ADR 0021). */
async function handOffFor(fs: FileSystemPort, courseRoot: string): Promise<HandOffPort> {
  const [{ tauriProcess }, { gitPublish }] = await Promise.all([import("./adapters/process/tauri/tauri-process.ts"), import("./adapters/publish/git/git-publish.ts")]);
  return createHandOff({ fs, rules: courseRules, git: gitPublish(tauriProcess, courseRoot), telemetry, newId: () => crypto.randomUUID() });
}

async function openLink(url: string): Promise<void> {
  if (!inTauri) {
    window.open(url, "_blank", "noopener");
    return;
  }
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  await openUrl(url);
}

/**
 * A folder the lecturer picks in the system's chooser, or null when they cancel. The desktop journeys answer
 * it through `studioChoosesFolder` on the window (ADR 0047): WebDriver can't reach the system's chooser, and
 * Tauri's invoke can't be replaced from a page.
 */
async function chooseFolder(title: string): Promise<string | null> {
  const answer = (globalThis as { studioChoosesFolder?: () => string | null }).studioChoosesFolder;
  if (answer !== undefined) return answer();
  const { open } = await import("@tauri-apps/plugin-dialog");
  // The chooser opens in Studio's home folder (STU-0423), else where the lecturer last chose a folder, not at the top of the computer.
  const folder = await open({ directory: true, title, defaultPath: chooserStart(await settings.get("homeFolder"), lastChosen()) });
  if (typeof folder !== "string") return null;
  try {
    localStorage.setItem(LAST_CHOSEN, folder);
  } catch {
    // Remembering where to start is a convenience only.
  }
  return folder;
}

const LAST_CHOSEN = "studio.lastChosenFolder";
/** The folder above the one last chosen, where the chooser starts; undefined the first time. */
function lastChosen(): string | undefined {
  try {
    const last = localStorage.getItem(LAST_CHOSEN);
    return last === null ? undefined : last.replace(/[\\/][^\\/]+[\\/]?$/, "") || last;
  } catch {
    return undefined;
  }
}

/** A folder the lecturer picks on this computer, and a saved file shown in its folder (the app only). */
const folders = inTauri
  ? {
      choose: chooseFolder,
      show(path: string) {
        void import("@tauri-apps/plugin-opener").then(({ revealItemInDir }) => revealItemInDir(path));
      },
    }
  : undefined;

/** A folder of material made into a course: what it would hold, and the step that makes it in a folder the lecturer picks. */
function materialFolder(folderName: string, files: DroppedFile[]) {
  return {
    folderName,
    preview: (answers: LoadAnswers) => planLoadedCourse(courseRules, answers, files, () => "preview"),
    async create(answers: LoadAnswers): Promise<OpenedCourse | { reason: string } | null> {
      const place = await coursePlace();
      if (place === null) return null;
      const created = await createLoadedCourse({ rules: courseRules, newId: () => crypto.randomUUID(), makeFolder: place.makeFolder }, answers, files);
      if (!created.ok) return { reason: created.reason };
      return openedNew(answers.name.trim(), created.fs, place.root());
    },
  };
}

/**
 * "Load a course": the lecturer points at a folder. A Tutors course opens as it is; any other folder is
 * read as their material, to make a new course from. In a plain browser, the sample course, or with
 * ?material, a sample folder of material.
 */
const recents = createRecentCourses(settings);

async function openCourse(path?: string): Promise<OpenedCourse | { material: ReturnType<typeof materialFolder> } | { missing: string } | null> {
  if (!inTauri) {
    if (new URLSearchParams(location.search).has("material")) {
      const loaded = await readLoadedFolder(new MemoryFileSystem(sampleMaterial));
      return loaded.kind === "material" ? { material: materialFolder("web-dev-2026", loaded.files) } : null;
    }
    const sample = new MemoryFileSystem(sampleCourse);
    return {
      name: "Sample course",
      key: "sample-course",
      companion: companionFor("sample-course"),
      authoring: authoringOver(sample, "sample-course"),
      publishing: null,
      handOff: null,
      live: null,
      rollOver: rollOverFrom(sample),
      borrow: borrowInto(sample),
      cards: cardsInto(sample),
    };
  }
  const { TauriFileSystem, openCourseRoot } = await import("./adapters/fs/tauri/tauri-fs.ts");
  let folder = path ?? (await chooseFolder("Choose a course, or a folder of your material, a course export or a course .zip"));
  if (typeof folder !== "string") return null;
  try {
    await openCourseRoot(folder);
  } catch (error) {
    // A recent course whose folder was moved or deleted: dropped from the list, and the lecturer is told.
    if (path === undefined) throw error;
    await recents.forget(path);
    return { missing: courseNameOf(path) };
  }
  let fs = new TauriFileSystem();
  const loaded = await readLoadedFolder(fs);
  if (loaded.kind === "material") {
    // A tutors.dev/create .zip among the material is named for its course (STU-0560).
    const zipped = zippedCourseIn(courseRules, loaded.files);
    return { material: materialFolder(zipped?.top || (folder.split(/[\\/]/).filter(Boolean).pop() ?? folder), loaded.files) };
  }
  if (loaded.at !== "") {
    // The folder unzipping a tutors.dev/create download makes holds the course one folder down (STU-0561).
    folder = `${folder}/${loaded.at}`;
    await openCourseRoot(folder);
    fs = new TauriFileSystem();
  }
  await recents.remember(folder);
  return {
    name: folder.split(/[\\/]/).filter(Boolean).pop() ?? folder,
    key: folder,
    companion: companionFor(folder),
    authoring: authoringOver(fs, folder, true),
    publishing: await publishingFor(fs, folder),
    handOff: await handOffFor(fs, folder),
    live: await liveFor(folder),
    rollOver: rollOverFrom(fs),
    borrow: borrowInto(fs),
    cards: cardsInto(fs),
    agent: await agentFor(folder),
  };
}

/**
 * Where a new course goes: Studio's home folder with no chooser, a place the lecturer picked for this course,
 * or, with no home yet, the folder they pick once as home (STU-0462..0464); in a plain browser, memory. With
 * the step that makes the course's own folder, named after it, inside. Null when the lecturer cancelled.
 */
async function coursePlace(elsewhere?: string): Promise<{ makeFolder: (name: string) => Promise<FileSystemPort>; root: () => string | null } | null> {
  if (!inTauri) return { makeFolder: () => Promise.resolve(new MemoryFileSystem({})), root: () => null };
  const { tauriCourseFolder } = await import("./adapters/fs/tauri/tauri-fs.ts");
  const parent = await courseParent({ home: () => settings.get("homeFolder"), setHome: (folder) => settings.set("homeFolder", folder), choose: chooseFolder }, elsewhere);
  if (parent === null) return null;
  const make = tauriCourseFolder(parent);
  let root: string | null = null;
  return {
    makeFolder: (name) => {
      root = `${parent}/${name}`;
      return make(name);
    },
    root: () => root,
  };
}

/** A course just made, opened: in its folder on disk, or in memory in a plain browser. */
async function openedNew(name: string, fs: FileSystemPort, root: string | null): Promise<OpenedCourse> {
  const key = root ?? `new:${name}`;
  if (root !== null) await recents.remember(root);
  return {
    name,
    key,
    companion: companionFor(key),
    authoring: authoringOver(fs, key, root !== null),
    publishing: root === null ? null : await publishingFor(fs, root),
    handOff: root === null ? null : await handOffFor(fs, root),
    live: root === null ? null : await liveFor(root),
    rollOver: rollOverFrom(fs),
    borrow: borrowInto(fs),
    cards: cardsInto(fs),
    ...(root === null ? {} : { agent: await agentFor(root) }),
  };
}

/** Creates the course in its own folder in Studio's home, or where the lecturer put it instead (in a plain browser, in memory), and opens it. */
async function createCourse(answers: CourseAnswers, elsewhere?: string): Promise<OpenedCourse | { reason: string } | null> {
  const place = await coursePlace(elsewhere);
  if (place === null) return null;
  const created = await createNewCourse({ rules: courseRules, newId: () => crypto.randomUUID(), makeFolder: place.makeFolder }, answers);
  if (!created.ok) return { reason: created.reason };
  return openedNew(answers.name.trim(), created.fs, place.root());
}

const newCourse = { check: checkAnswers, create: createCourse };

/**
 * The Studio guide (ADR 0072): the course about Studio that this build carries. Opened as it is from the folder
 * Studio made it in, or made fresh in a folder the lecturer picks (in a plain browser, in memory).
 */
const studioGuide = {
  open: () =>
    openGuide<OpenedCourse>({
      remembered: () => (inTauri ? settings.get("guideFolder") : Promise.resolve(null)),
      remember: (folder) => settings.set("guideFolder", folder),
      async open(folder) {
        const opened = await openCourse(folder);
        return opened !== null && !("missing" in opened) && !("material" in opened) ? opened : null;
      },
      async make() {
        const place = await coursePlace();
        if (place === null) return null;
        const made = await createGuideCourse({ guide: bundledGuide, newId: () => crypto.randomUUID(), makeFolder: place.makeFolder });
        if (!made.ok) return { reason: made.reason };
        const folder = place.root();
        return { opened: await openedNew(GUIDE_NAME, made.fs, folder), folder };
      },
    }),
};

/** The preview's library: the sample course, which has problems to fix, beside a reference course made fresh. */
function previewLibrary(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [path, content] of Object.entries(sampleCourse)) files[`sample-course/${path}`] = content;
  const made = courseRules.newCourseFiles({ ...SAMPLE_COURSE, name: "Web Development II" });
  for (const file of made) files[`web-development-2/${file.path}`] = file.content;
  return files;
}

// The library (ADR 0061): folders Studio searches for courses, read through the Rust side; in a plain browser,
// one folder in memory holding the sample course.
// Google Drive folders (ADR 0064) go through the Drive API; Studio's Google client id comes from the release build.
const previewShared = new MemoryFileSystem({});
const drive = googleDrive({
  secrets,
  clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined,
  clientSecret: import.meta.env.VITE_GOOGLE_CLIENT_SECRET || undefined,
  loopback: inTauri ? (await import("./adapters/registry/tauri/tauri-loopback.ts")).tauriLoopback : undefined,
});
const libraryPort = routedLibrary(
  inTauri ? (await import("./adapters/library/tauri/tauri-library.ts")).tauriLibrary : memoryLibrary({ Teaching: new MemoryFileSystem(previewLibrary()), Shared: previewShared }),
  drive.library,
);
const registryPort = routedRegistry(
  inTauri ? (await import("./adapters/registry/tauri/tauri-registry.ts")).tauriRegistry : memoryRegistry({ Shared: previewShared }),
  drive.registry,
);
const composeDeps = { library: libraryPort, rules: courseRules, newId: () => crypto.randomUUID(), today: () => new Date().toISOString().slice(0, 10) };
const shareDeps = { ...composeDeps, registry: registryPort };
// The library in Tutors (ADR 0068): ready library courses built from copies, listed on Tutors' home page.
const libraryTutors = inTauri ? (await import("./adapters/local-tutors/tauri/tauri-library-tutors.ts")).tauriLibraryTutors : null;
const library: LibraryScreen = {
  tutorsCards: () => tutorsCards.read(),
  tutors: libraryTutors && appTutors ? (courses, watch) => showLibraryInTutors({ library: libraryTutors, tutors: appTutors }, courses, watch) : undefined,
  shelf: createLibrary({ library: libraryPort, rules: courseRules, settings: inTauri ? settings : new MemorySettings({ libraryFolders: ["Teaching"] }) }),
  async preview(answers, picks) {
    const planned = await planComposedCourse(composeDeps, answers, picks);
    return planned.ok ? { ok: true, summary: planned.compose.plan.summary, notes: planned.compose.notes } : planned;
  },
  // Composing a course (ADR 0062): always a copy, made in Studio's home folder, then opened.
  async create(answers, picks) {
    const place = await coursePlace();
    if (place === null) return null;
    const made = await createComposedCourse({ ...composeDeps, makeFolder: place.makeFolder }, answers, picks);
    if (!made.ok) return { reason: made.reason };
    return openedNew(answers.name.trim(), made.fs, place.root());
  },
  // Offered only when the build carries Google's client id (STU-0284): lecturers sign in, never paste a token.
  drive: offeredDrive({ account: drive.account, open: (url) => void openLink(url) }),
  // Sharing into a folder registry (ADR 0063): in a plain browser, a registry in memory called Shared.
  share: {
    choose: async () => (inTauri ? ((await chooseFolder("Choose a registry folder, or an empty folder to start one")) as string | null) : "Shared"),
    async preview(request) {
      const planned = await planShare(shareDeps, request);
      return planned.ok ? { ok: true, summary: planned.share.plan.summary, notes: planned.share.notes } : planned;
    },
    async apply(request) {
      const shared = await share(shareDeps, request);
      return shared.ok ? { shared: `${shared.share.publisher}/${shared.share.name} version ${shared.share.version}` } : { reason: shared.reason };
    },
  },
};

// Studio reopens the course the lecturer last had open (feature 9); if it has gone, the start screen shows.
const lastCourse = inTauri ? await recents.last() : null;
const reopened = lastCourse === null ? null : await openCourse(lastCourse).catch(() => null);
const initialCourse = reopened !== null && "authoring" in reopened ? reopened : undefined;

mount(App, {
  target: document.getElementById("app")!,
  props: {
    openCourse,
    newCourse,
    studioGuide,
    library,
    recent: inTauri
      ? {
          list: () => recents.list(),
          forget: (path: string) => recents.forget(path),
          restore: (path: string, at: number) => recents.restore(path, at),
          open: (path: string) => openCourse(path),
        }
      : undefined,
    initialCourse,
    openLink: (url: string) => void openLink(url),
    folders,
    preferences,
    accounts: hosting === null ? undefined : createAccounts({ hosting, open: (url: string) => void openLink(url) }),
    initialAppearance,
    rulesVersion: courseRules.version,
    tutors: appTutors,
    guide: createCompanion({ assistant: noAssistant }),
    // The lecturer's own folder, read only through Studio's Rust commands (ADR 0035); the app only.
    myFiles: inTauri ? createMyFiles((await import("./adapters/own-files/tauri/tauri-own-files.ts")).tauriOwnFiles) : undefined,
    updates,
    usage,
    // "Add the command line to this computer" in Settings, Advanced (ADR 0053); the app only.
    commandLine: inTauri ? (await import("./adapters/command-line/tauri/tauri-command-line.ts")).tauriCommandLine : undefined,
  },
});
