import { findFolder } from "../../domain/arrange.ts";
import { BIN_FOLDER, binName } from "../../domain/history.ts";
import { stepsOf } from "../../domain/lab-steps.ts";
import { CASES_FILE, casesAfter, casesYaml } from "../../domain/tutor-cases.ts";
import type { FileOp, Plan } from "../../domain/plan.ts";
import {
  publishedPath,
  rulesAfter,
  TUTOR_FILE,
  TUTOR_WORDS,
  tutorYaml,
  withoutWidening,
  withWish,
  type TutorDepth,
  type TutorHints,
  type TutorPolicy,
  type TutorWish,
} from "../../domain/tutor-limits.ts";
import type { ArrangePlan, TutorView } from "../ports/authoring.ts";
import type { CourseRulesPort } from "../ports/course-rules.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import type { TutorLimitsPort } from "../ports/tutor-limits.ts";

const encode = (text: string) => new TextEncoder().encode(text);

/** What the AI tutor may do, course-wide and place by place (STU-0576 to STU-0584): read from ai.yaml, changed only through accepted plans. */
export function tutorLimitUseCases(deps: { fs: FileSystemPort; rules: CourseRulesPort; tutorLimits?: TutorLimitsPort; newId: () => string }) {
  const { fs, rules, tutorLimits: limits } = deps;

  const fileText = async () => ((await fs.exists(TUTOR_FILE)) ? new TextDecoder().decode(await fs.read(TUTOR_FILE)) : null);
  const ceilingOf = (level: string) => limits?.levels().find((known) => known.id === level)?.depth;

  /** The steps of a lab, by file; none for anything else. */
  async function stepsIn(path: string) {
    const folder = path === "" ? undefined : findFolder(await rules.buildTree(fs), path);
    return folder?.kind === "lab" ? stepsOf((await fs.list(path)).filter((entry) => entry.kind === "file").map((entry) => entry.name)) : [];
  }

  /** The plan that writes the policy, tidied so nothing in it allows more than what is above it. */
  function written(policy: TutorPolicy, ceiling: TutorDepth, before: string | null, summary: string, select: string): ArrangePlan {
    const content = tutorYaml(withoutWidening(policy, ceiling));
    if (content === before) return { ok: false, message: TUTOR_WORDS.same };
    return { ok: true, plan: { id: deps.newId(), summary, ops: [{ op: "write", path: TUTOR_FILE, content: encode(content) }] }, notes: [], select };
  }

  return {
    /** What the tutor may do at a place, and what set it; null where Studio was given no platform to ask. */
    async tutor(path: string): Promise<TutorView | null> {
      if (limits === undefined) return null;
      const levels = [...limits.levels()];
      const text = await fileText();
      if (text === null) return { state: "off", levels };
      const read = limits.read(text);
      if (!read.ok) return { state: "unreadable", levels, message: TUTOR_WORDS.unreadable(read.problem) };
      const { policy } = read;
      const own = policy.rules.find((rule) => rule.where === path);
      const at = limits.at(policy, path);
      const above = limits.at({ ...policy, rules: policy.rules.filter((rule) => rule !== own) }, path);
      if (!at.ok || !above.ok) return { state: "unreadable", levels, message: TUTOR_WORDS.wider };
      const solutions = new Set(policy.rules.filter((rule) => rule.solution).map((rule) => rule.where));
      return {
        state: "on",
        levels,
        policy,
        limit: at.limit,
        above: above.limit,
        own: { hints: own?.hints, depth: own?.depth },
        steps: (await stepsIn(path)).map(({ file, title }) => ({ file, title, solution: solutions.has(publishedPath(`${path}/${file}`)) })),
      };
    },

    /** The plan that turns the tutor on for the course at a level, changes that, or takes it away (STU-0576, STU-0577). */
    async planTutor(wanted: { level: string; hints: TutorHints } | null): Promise<ArrangePlan> {
      const before = await fileText();
      if (wanted === null) {
        if (before === null) return { ok: false, message: TUTOR_WORDS.none };
        const binned = new Set((await fs.exists(BIN_FOLDER)) ? (await fs.list(BIN_FOLDER)).map((entry) => entry.name) : []);
        const ops: FileOp[] = [{ op: "move", from: TUTOR_FILE, to: `${BIN_FOLDER}/${binName(TUTOR_FILE, binned)}` }];
        return { ok: true, plan: { id: deps.newId(), summary: "Take the AI tutor off this course", ops }, notes: [], select: "" };
      }
      const ceiling = ceilingOf(wanted.level);
      if (ceiling === undefined) return { ok: false, message: TUTOR_WORDS.level(wanted.level) };
      const read = before === null ? null : limits!.read(before);
      if (read?.ok === false) return { ok: false, message: TUTOR_WORDS.unreadable(read.problem) };
      const kept: TutorPolicy = read?.policy ?? { ...wanted, rules: [] };
      return written({ ...kept, ...wanted }, ceiling, before, before === null ? "Turn the AI tutor on for this course" : "Change what the AI tutor may do in this course", "");
    },

    /** The plan that narrows the tutor at a topic, an item or a lab's steps, or takes the narrowing off (STU-0578 to STU-0581). */
    async planTutorLimit(path: string, wish: TutorWish): Promise<ArrangePlan> {
      const before = await fileText();
      if (limits === undefined || before === null) return { ok: false, message: TUTOR_WORDS.offFirst };
      const read = limits.read(before);
      if (!read.ok) return { ok: false, message: TUTOR_WORDS.unreadable(read.problem) };
      const folder = path === "" ? undefined : findFolder(await rules.buildTree(fs), path);
      const ceiling = ceilingOf(read.policy.level);
      if (folder === undefined || folder.kind === null || ceiling === undefined) return { ok: false, message: TUTOR_WORDS.noPlace };
      const next = withWish(
        read.policy,
        path,
        wish,
        (await stepsIn(path)).map((step) => step.file),
      );
      if (!limits.at(next, path).ok) return { ok: false, message: TUTOR_WORDS.wider };
      return written(next, ceiling, before, `Change what the AI tutor may do in "${folder.title ?? folder.name}"`, path);
    },

    /** The plan with the limits and the judged questions moved along with what it moves (STU-0583, STU-0598); as it was when none is touched. */
    async withTutorLimits(plan: Plan): Promise<Plan> {
      if (
        limits === undefined ||
        !plan.ops.some((op) => op.op === "move") ||
        plan.ops.some((op) => (op.op === "move" ? [op.from, op.to] : [op.path]).some((path) => path === TUTOR_FILE || path === CASES_FILE))
      )
        return plan;
      return { ...plan, ops: [...plan.ops, ...(await limitsMoved(plan)), ...(await casesMoved(plan))] };
    },
  };

  /** The write that moves the limits along, if a plan touches any. */
  async function limitsMoved(plan: Plan): Promise<FileOp[]> {
    if (limits === undefined) return [];
    const before = await fileText();
    const read = before === null ? null : limits.read(before);
    const ceiling = read?.ok ? ceilingOf(read.policy.level) : undefined;
    if (!read?.ok || ceiling === undefined) return [];
    const moved = rulesAfter(read.policy.rules, plan.ops);
    if (JSON.stringify(moved) === JSON.stringify(read.policy.rules)) return [];
    return [{ op: "write", path: TUTOR_FILE, content: encode(tutorYaml(withoutWidening({ ...read.policy, rules: moved }, ceiling))) }];
  }

  /** The write that moves the judged questions along, if a plan touches any (STU-0598). */
  async function casesMoved(plan: Plan): Promise<FileOp[]> {
    const read = limits !== undefined && (await fs.exists(CASES_FILE)) ? limits.readCases(new TextDecoder().decode(await fs.read(CASES_FILE))) : null;
    if (!read?.ok) return [];
    const moved = casesAfter(read.cases, plan.ops);
    if (JSON.stringify(moved) === JSON.stringify(read.cases)) return [];
    return [{ op: "write", path: CASES_FILE, content: encode(casesYaml(moved)) }];
  }
}
