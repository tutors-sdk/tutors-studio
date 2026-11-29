import type { UndoStep } from "../../domain/history.ts";
import { checkPlan, type FileOp, type Plan } from "../../domain/plan.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import { studioBusy } from "../busy.ts";

type Undo = () => Promise<void>;

/** What applyPlan did: on success, the steps that would put it back later (newest first), for the history. */
export type Applied = { ok: true; undo: UndoStep[] } | { ok: false; blockedBy: string; reason: string };

async function run(fs: FileSystemPort, op: Exclude<FileOp, { op: "delete" }>): Promise<{ rollback: Undo; step: UndoStep }> {
  if (op.op === "move") {
    await fs.move(op.from, op.to);
    return { rollback: () => fs.move(op.to, op.from), step: { kind: "move-back", now: op.to, was: op.from } };
  }
  const previous = (await fs.exists(op.path)) ? await fs.read(op.path) : null;
  await fs.write(op.path, op.content);
  return previous === null
    ? { rollback: () => fs.remove(op.path), step: { kind: "bin", path: op.path, written: op.content } }
    : { rollback: () => fs.write(op.path, previous), step: { kind: "restore", path: op.path, content: previous, written: op.content } };
}

const pathOf = (op: FileOp): string => (op.op === "move" ? op.from : op.path);
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Applies a plan whole or not at all (ADR 0004, STU-0004). A plan that fails checkPlan is refused before
 * anything runs. If an op fails part-way, every op already applied is undone in reverse order, and the
 * result names the file that blocked it. A plan that applies returns the steps that put it back (STU-0091).
 */
export function applyPlan(fs: FileSystemPort, plan: Plan): Promise<Applied> {
  return studioBusy.during(() => applyWhole(fs, plan));
}

async function applyWhole(fs: FileSystemPort, plan: Plan): Promise<Applied> {
  const problems = checkPlan(plan);
  if (problems.length > 0) {
    const first = problems[0];
    return { ok: false, blockedBy: "path" in first ? first.path : "", reason: `the plan was refused before anything changed (${first.kind})` };
  }
  // checkPlan has made sure a plan that deletes does only that, inside the bin. A delete has no way back,
  // so there is nothing to roll back and nothing for the history to undo (ADR 0074).
  const deletes = plan.ops.flatMap((op) => (op.op === "delete" ? [op] : []));
  if (deletes.length > 0) {
    for (const op of deletes) {
      try {
        await fs.remove(op.path);
      } catch (error) {
        return { ok: false, blockedBy: op.path, reason: reasonOf(error) };
      }
    }
    return { ok: true, undo: [] };
  }
  const done: { rollback: Undo; step: UndoStep }[] = [];
  for (const op of plan.ops) {
    if (op.op === "delete") continue;
    try {
      done.push(await run(fs, op));
    } catch (error) {
      for (const { rollback } of done.reverse()) await rollback();
      return { ok: false, blockedBy: pathOf(op), reason: reasonOf(error) };
    }
  }
  return { ok: true, undo: done.reverse().map(({ step }) => step) };
}
