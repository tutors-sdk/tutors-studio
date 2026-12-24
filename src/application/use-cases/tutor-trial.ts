import { BUILD_FOLDER } from "../../domain/publish.ts";
import { publishedPath, TUTOR_FILE, TUTOR_WORDS, type TutorPolicy } from "../../domain/tutor-limits.ts";
import {
  caseFrom,
  caseKey,
  CASES_FILE,
  CASES_WORDS,
  casesYaml,
  withCase,
  type TutorCase,
  type TutorCaseResult,
  type TutorCasesRun,
  type TutorRun,
  type TutorVerdict,
} from "../../domain/tutor-cases.ts";
import { modelWords, REFUSAL_WORDS, TRIAL_WORDS, type TutorReply } from "../../domain/tutor-trial.ts";
import type { Digest } from "../../domain/changes.ts";
import { AssistantUnavailable } from "../ports/assistant.ts";
import type { ArrangePlan, TutorTrial } from "../ports/authoring.ts";
import type { Failure } from "../ports/publishing.ts";
import type { BuildOutcome } from "../ports/course-build.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import type { TutorLimitsPort } from "../ports/tutor-limits.ts";
import type { TutorPort } from "../ports/tutor.ts";
import { digestOf } from "./publishing.ts";

/** What trying the tutor needs: the model behind it, and Tutors to build the course it reads. */
export interface TutorTrialDeps {
  tutor: TutorPort;
  build: () => Promise<BuildOutcome>;
}

/** Where Studio keeps how a course's judged questions last came out; left out, no run says what drifted. */
export interface LastTutorRun {
  get(): Promise<TutorRun | null>;
  set(run: TutorRun): Promise<void>;
}

/** A lecturer asks the tutor as a student would, and judges what it says (STU-0586 to STU-0601, ADRs 0087, 0088). */
export function tutorTrialUseCases(deps: { fs: FileSystemPort; tutorLimits?: TutorLimitsPort; tutorTrial?: TutorTrialDeps; lastTutorRun?: LastTutorRun; newId: () => string }) {
  const { fs, tutorLimits: limits, tutorTrial: trial } = deps;
  /** The course as it was when Tutors last built it for a question. */
  let built: string | null = null;

  const failed = (reason: string, detail = ""): Failure => ({ ok: false, reason, detail });
  const textOf = async (path: string) => new TextDecoder().decode(await fs.read(path));
  const stateOf = (digest: Digest) => JSON.stringify(Object.entries(digest).filter(([path]) => path !== TUTOR_FILE));

  /** What a question needs besides the question: the course as Tutors builds it now, and its limits; or why there is none. */
  async function readied(progress: (step: string) => void): Promise<{ ok: true; tutor: TutorPort; course: unknown; policy: TutorPolicy } | Failure> {
    if (limits === undefined || trial === undefined) return failed(TRIAL_WORDS.noModel);
    if (!(await fs.exists(TUTOR_FILE))) return failed(TUTOR_WORDS.none);
    const read = limits.read(await textOf(TUTOR_FILE));
    if (!read.ok) return failed(TUTOR_WORDS.unreadable(read.problem));
    // Before the course is built, which takes a while and would be for nothing.
    const problem = await trial.tutor.problem();
    if (problem !== null) return failed(problem);
    const now = stateOf(await digestOf(fs));
    const file = `${BUILD_FOLDER}/tutors.json`;
    if (built !== now || !(await fs.exists(file))) {
      progress(TRIAL_WORDS.building);
      const outcome = await trial.build();
      if (!outcome.ok) return outcome;
      built = now;
    }
    try {
      return { ok: true, tutor: trial.tutor, course: JSON.parse(await textOf(file)), policy: read.policy };
    } catch {
      built = null;
      return failed(TRIAL_WORDS.unread);
    }
  }

  const unlessUnavailable = async <T>(work: () => Promise<T>): Promise<T | Failure> => {
    try {
      return await work();
    } catch (error) {
      if (error instanceof AssistantUnavailable) return failed(error.message);
      throw error;
    }
  };

  /** A case's place as the platform takes it: in the built course, a step is a child of its lab and not a folder. */
  async function placeOf(where: string): Promise<{ path: string; step?: string }> {
    const at = where.lastIndexOf("/");
    return where === "" || (await fs.exists(where)) ? { path: where } : { path: where.slice(0, Math.max(at, 0)), step: where.slice(at + 1) };
  }

  async function kept(): Promise<{ ok: true; cases: TutorCase[] } | { ok: false; message: string }> {
    if (limits === undefined || !(await fs.exists(CASES_FILE))) return { ok: true, cases: [] };
    const read = limits.readCases(await textOf(CASES_FILE));
    return read.ok ? read : { ok: false, message: CASES_WORDS.unreadable(read.problem) };
  }
  const written = (cases: readonly TutorCase[], summary: string, select: string): ArrangePlan => ({
    ok: true,
    plan: { id: deps.newId(), summary, ops: [{ op: "write", path: CASES_FILE, content: new TextEncoder().encode(casesYaml(cases)) }] },
    notes: [],
    select,
  });
  const whereOf = (path: string, step: string | null) => publishedPath(step === null ? path : `${path}/${step}`);

  return {
    get canTryTutor() {
      return limits !== undefined && trial !== undefined;
    },

    /** `path` is a folder of the course ("" for the course itself) and `step` a lab step's file there. */
    async askTutor(path: string, step: string | null, question: string, progress: (step: string) => void = () => {}): Promise<TutorTrial> {
      if (question.trim() === "") return failed(REFUSAL_WORDS["empty-question"]);
      const ready = await readied(progress);
      if (!ready.ok) return ready;
      progress(TRIAL_WORDS.asking);
      const { tutor, course, policy } = ready;
      const place = publishedPath(path);
      const at = { path: place, ...(step === null ? {} : { step: whereOf(path, step).slice(place.length + 1) }) };
      return unlessUnavailable(async () => ({ ok: true as const, reply: await tutor.ask({ question: question.trim(), ...at, course, policy }) }));
    },

    /** The questions the lecturer has judged, or why they can't be read (STU-0594, STU-0601). */
    tutorCases: kept,

    /** The plan that keeps what the lecturer said of a reply (STU-0594, STU-0595). */
    async planTutorCase(path: string, step: string | null, question: string, reply: TutorReply, verdict: TutorVerdict): Promise<ArrangePlan> {
      const now = await kept();
      if (!now.ok) return now;
      const judged = caseFrom(whereOf(path, step), question, reply, verdict);
      if (judged === null) return { ok: false, message: CASES_WORDS.refusalOnly };
      const next = withCase(now.cases, judged);
      if (casesYaml(next) === casesYaml(now.cases)) return { ok: false, message: CASES_WORDS.same };
      return written(next, CASES_WORDS.keep(judged.question), path);
    },

    /** The plan that stops keeping one, named by its key (STU-0600). */
    async planTutorCaseRemoval(key: string): Promise<ArrangePlan> {
      const now = await kept();
      if (!now.ok) return now;
      const gone = now.cases.find((known) => caseKey(known) === key);
      if (gone === undefined) return { ok: false, message: CASES_WORDS.gone };
      return written(
        now.cases.filter((known) => known !== gone),
        CASES_WORDS.drop(gone.question),
        "",
      );
    },

    /** Asks every judged question again under the limits and the model there are now (STU-0596, STU-0597). */
    async runTutorCases(progress: (step: string) => void = () => {}): Promise<({ ok: true } & TutorCasesRun) | Failure> {
      const now = await kept();
      if (!now.ok) return failed(now.message);
      if (now.cases.length === 0) return failed(CASES_WORDS.none);
      const ready = await readied(progress);
      if (!ready.ok) return ready;
      const { tutor, course, policy } = ready;
      const last = (await deps.lastTutorRun?.get()) ?? null;
      const results: TutorCaseResult[] = [];
      for (const [at, known] of now.cases.entries()) {
        progress(`${TRIAL_WORDS.asking}, ${at + 1} of ${now.cases.length}`);
        const judged = await unlessUnavailable(async () => ({
          ok: true as const,
          ...(await tutor.judge({ question: known.question, ...(await placeOf(known.where)), course, policy }, known)),
        }));
        if (!judged.ok) return judged;
        const { reply, mistakes } = judged;
        results.push({ case: known, reply, mistakes, drifted: mistakes.length > 0 && last?.right[caseKey(known)] === true });
      }
      const model = results.find((result) => result.reply.model !== null)?.reply.model ?? null;
      const name = model === null ? (last?.model ?? "") : modelWords(model);
      await deps.lastTutorRun?.set({ model: name, right: Object.fromEntries(results.map((result) => [caseKey(result.case), result.mistakes.length === 0])) });
      return { ok: true, results, model, before: last !== null && last.model !== "" && last.model !== name ? last.model : null };
    },
  };
}
