import { BUILD_FOLDER } from "../../domain/publish.ts";
import { publishedPath, TUTOR_FILE, TUTOR_WORDS } from "../../domain/tutor-limits.ts";
import { REFUSAL_WORDS, TRIAL_WORDS, type TutorReply } from "../../domain/tutor-trial.ts";
import type { Digest } from "../../domain/changes.ts";
import { AssistantUnavailable } from "../ports/assistant.ts";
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
export type TutorTrial = { ok: true; reply: TutorReply } | { ok: false; reason: string; detail: string };

/** A lecturer asks the tutor as a student would (STU-0586 to STU-0592). It writes nothing but Tutors' own build. */
export function tutorTrialUseCases(deps: { fs: FileSystemPort; tutorLimits?: TutorLimitsPort; tutorTrial?: TutorTrialDeps }) {
  const { fs, tutorLimits: limits, tutorTrial: trial } = deps;
  /** The course as it was when Tutors last built it for a question. */
  let built: string | null = null;

  const failed = (reason: string, detail = ""): TutorTrial => ({ ok: false, reason, detail });
  const stateOf = (digest: Digest) => JSON.stringify(Object.entries(digest).filter(([path]) => path !== TUTOR_FILE));

  return {
    get canTryTutor() {
      return limits !== undefined && trial !== undefined;
    },

    /** `path` is a folder of the course ("" for the course itself) and `step` a lab step's file there. */
    async askTutor(path: string, step: string | null, question: string, progress: (step: string) => void = () => {}): Promise<TutorTrial> {
      if (limits === undefined || trial === undefined) return failed(TRIAL_WORDS.noModel);
      if (question.trim() === "") return failed(REFUSAL_WORDS["empty-question"]);
      if (!(await fs.exists(TUTOR_FILE))) return failed(TUTOR_WORDS.none);
      const read = limits.read(new TextDecoder().decode(await fs.read(TUTOR_FILE)));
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
      let course: unknown;
      try {
        course = JSON.parse(new TextDecoder().decode(await fs.read(file)));
      } catch {
        built = null;
        return failed(TRIAL_WORDS.unread);
      }
      progress(TRIAL_WORDS.asking);
      try {
        const place = publishedPath(path);
        const reply = await trial.tutor.ask({
          question: question.trim(),
          path: place,
          ...(step === null ? {} : { step: publishedPath(`${path}/${step}`).slice(place.length + 1) }),
          course,
          policy: read.policy,
        });
        return { ok: true, reply };
      } catch (error) {
        if (error instanceof AssistantUnavailable) return failed(error.message);
        throw error;
      }
    },
  };
}
