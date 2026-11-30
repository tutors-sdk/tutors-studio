import { liveLinkFor, liveSteps, NO_READER, tutorsFolderProblem } from "../../domain/live-tutors.ts";
import type { CourseBuildPort } from "../ports/course-build.ts";
import type { LocalTutorsPort } from "../ports/local-tutors.ts";
import type { Failure } from "../ports/publishing.ts";
import type { LiveTutorsPort, LiveUpdate } from "../ports/live-tutors.ts";
import type { TutorsGuidePort } from "../ports/tutors-guide.ts";
import { guideVisit, NO_GUIDE_IN_TUTORS } from "../../domain/guide.ts";

export interface LiveTutorsDeps {
  build: CourseBuildPort;
  /** Tutors run from the lecturer's own copy (Advanced, ADR 0042). */
  tutors: LocalTutorsPort;
  /** The Tutors reader inside Studio, used when the lecturer has chosen no copy of their own (ADR 0045). */
  inside?: LocalTutorsPort;
  /** The lecturer's copy of Tutors, kept in Studio's settings; null until they choose one. */
  folder: { get(): Promise<string | null>; set(folder: string | null): Promise<void> };
  /** Whether the lecturer may use their own copy of Tutors: Advanced mode in the app (STU-0309); always, by default. */
  ownAllowed?: () => Promise<boolean>;
  /** The Studio guide, built and carried by Studio, listed on Tutors' home page (ADR 0078); absent where Studio carries none. */
  guide?: TutorsGuidePort;
  /**
   * Where Tutors opens (STU-0419): Studio's own Tutors window when the lecturer turned it on in Settings, else their
   * web browser. Without it, the window, as the headless CLI prints the link.
   */
  where?: { inWindow(): Promise<boolean>; browser(link: string): Promise<void> };
  /** Milliseconds, to say how long a rebuild took; Date.now by default. */
  now?: () => number;
}

const noFolder: Failure = { ok: false, reason: "Choose your copy of Tutors first: the folder you cloned tutors-sdk/tutors-mono-repo into.", detail: "" };

export function createLiveTutors(deps: LiveTutorsDeps): LiveTutorsPort {
  let link: string | null = null;
  /** The Tutors the course is live in: the one inside Studio, or the lecturer's own copy. */
  let active: LocalTutorsPort = deps.inside ?? deps.tutors;
  /** The rebuild running now, and whether another change arrived while it ran. */
  let running: Promise<LiveUpdate> | null = null;
  let again = false;

  const check = async (folder: string): Promise<{ ok: true } | Failure> => {
    const problem = tutorsFolderProblem(await deps.tutors.facts(folder));
    return problem === null ? { ok: true } : { ok: false, reason: problem, detail: "" };
  };

  const ownAllowed = deps.ownAllowed ?? (async () => true);
  /**
   * The Tutors to use and the lecturer's own folder for it: their copy where they chose one and may use it, else
   * the one inside Studio (STU-0309); or why there is none.
   */
  const which = async (): Promise<{ tutors: LocalTutorsPort; folder: string | null } | Failure> => {
    const allowed = await ownAllowed();
    const folder = allowed ? await deps.folder.get() : null;
    if (folder !== null) {
      const checked = await check(folder);
      return checked.ok ? { tutors: deps.tutors, folder } : checked;
    }
    if (deps.inside !== undefined) return { tutors: deps.inside, folder: null };
    return allowed ? noFolder : { ok: false, reason: NO_READER, detail: "" };
  };

  /** Serves the guide's build, so a guide listed on Tutors' home page opens (STU-0430); its port, or null. Never fails the Tutors window. */
  const serveGuide = async (): Promise<number | null> => (deps.guide ? deps.guide.serve().catch(() => null) : null);

  /** Shows a link in the Tutors window, or opens it in the browser while the window is off (STU-0419). */
  const show = async (tutors: LocalTutorsPort, link: string) => {
    if (deps.where === undefined || (await deps.where.inWindow())) await tutors.show(link);
    else await deps.where.browser(link);
  };

  const now = deps.now ?? Date.now;
  const rebuild = async (): Promise<LiveUpdate> => {
    const began = now();
    const built = await deps.build.build();
    if (!built.ok) return { ok: false, reason: `Tutors still shows the last build. ${built.reason}`, detail: built.detail };
    if (again) return { ok: true, ms: now() - began };
    await active.refresh();
    return { ok: true, ms: now() - began };
  };

  return {
    folder: () => deps.folder.get(),
    async choose(folder) {
      const checked = await check(folder);
      if (checked.ok) await deps.folder.set(folder);
      return checked;
    },
    async forget() {
      await deps.folder.set(null);
    },
    get inside() {
      return deps.inside !== undefined;
    },
    ownAllowed,
    async home(progress = () => {}) {
      const chosen = await which();
      if ("ok" in chosen) return chosen;
      const { tutors, folder } = chosen;
      if (tutors.home === undefined) return { ok: false, reason: "This Tutors can only show a course.", detail: "" };
      const opened = await tutors.home(folder ?? "", progress);
      if (!opened.ok) return opened;
      // Stop stops this Tutors too, whether a course is live in it or not.
      active = tutors;
      const guide = await serveGuide();
      progress(liveSteps.open);
      // The guide joins the courses on Tutors' home page (STU-0426); the page opens whether or not it can. In a
      // browser, only a page of the reader's own can list it, so the browser opens Studio's page there (STU-0432).
      const visit = guide === null ? null : guideVisit(guide);
      if (deps.where === undefined || (await deps.where.inWindow())) {
        await tutors.show(opened.link);
        if (visit !== null) await deps.guide?.list(opened.link, visit).catch(() => {});
      } else {
        const home = visit === null ? opened.link : ((await deps.guide?.browserHome(opened.link, visit).catch(() => null)) ?? opened.link);
        await deps.where.browser(home);
      }
      return opened;
    },
    async guide(progress = () => {}) {
      const chosen = await which();
      if ("ok" in chosen) return chosen;
      const { tutors, folder } = chosen;
      if (tutors.home === undefined) return { ok: false, reason: "This Tutors can only show a course.", detail: "" };
      const guide = await serveGuide();
      if (guide === null) return { ok: false, reason: NO_GUIDE_IN_TUTORS, detail: "" };
      const opened = await tutors.home(folder ?? "", progress);
      if (!opened.ok) return opened;
      active = tutors;
      progress(liveSteps.open);
      // The reader lists a course on its home page once it is read there, so the guide stays listed after (STU-0441).
      const link = liveLinkFor(opened.link, guide);
      await show(tutors, link);
      return { ok: true, link };
    },
    async start(progress = () => {}) {
      const chosen = await which();
      if ("ok" in chosen) return chosen;
      const { tutors, folder } = chosen;
      progress(liveSteps.build);
      const built = await deps.build.build();
      if (!built.ok) return built;
      const started = await tutors.start(folder ?? "", progress);
      if (!started.ok) return started;
      await serveGuide();
      active = tutors;
      progress(liveSteps.open);
      await show(tutors, started.link);
      link = started.link;
      return { ok: true, link: started.link };
    },
    changed() {
      if (link === null) return Promise.resolve({ ok: true, ms: 0 });
      if (running !== null) {
        again = true;
        return running;
      }
      const run = async (): Promise<LiveUpdate> => {
        await active.note("updating");
        let result = await rebuild();
        while (again && link !== null) {
          again = false;
          result = await rebuild();
        }
        if (!result.ok && link !== null) await active.note("failed");
        return result;
      };
      running = run().finally(() => (running = null));
      return running;
    },
    async stop() {
      link = null;
      again = false;
      await active.stop();
    },
    get live() {
      return link !== null;
    },
    get link() {
      return link;
    },
  };
}
