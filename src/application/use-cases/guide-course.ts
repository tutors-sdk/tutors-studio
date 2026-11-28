import { GUIDE_FOLDER, GUIDE_NAME, inGuide } from "../../domain/guide.ts";
import type { Plan } from "../../domain/plan.ts";
import type { FileSystemPort } from "../ports/file-system.ts";
import type { GuidePort } from "../ports/guide.ts";
import { applyPlan } from "./apply-plan.ts";

/**
 * The plan that makes the Studio guide (STU-0357): every file the guide holds, written fresh into a folder of
 * its own. Nothing is written; the plan is applied once the lecturer asked for the guide (ADR 0004, ADR 0072).
 */
export function planGuideCourse(files: readonly { path: string; content: Uint8Array }[], newId: () => string): Plan {
  const ops = files
    .filter((file) => inGuide(file.path))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((file) => ({ op: "write" as const, path: file.path, content: file.content }));
  return { id: newId(), summary: `Make the ${GUIDE_NAME} in a folder called ${GUIDE_FOLDER}: ${ops.length} files`, ops };
}

export interface GuideCourseDeps {
  guide: GuidePort;
  newId: () => string;
  /** Makes the guide's empty folder and returns the file system rooted at it; fails, creating nothing, when it is already there. */
  makeFolder: (name: string) => Promise<FileSystemPort>;
}

export type GuideCourseResult = { ok: true; folder: string; fs: FileSystemPort } | { ok: false; reason: string };

/** Makes the Studio guide: its folder, then the whole plan, or nothing and the reason (STU-0357, STU-0360). */
export async function createGuideCourse(deps: GuideCourseDeps): Promise<GuideCourseResult> {
  const plan = planGuideCourse(await deps.guide.files(), deps.newId);
  if (plan.ops.length === 0) return { ok: false, reason: "This copy of Studio carries no guide, so nothing was created." };
  let fs: FileSystemPort;
  try {
    fs = await deps.makeFolder(GUIDE_FOLDER);
  } catch (error) {
    return { ok: false, reason: `Nothing was created: ${error instanceof Error ? error.message : String(error)}` };
  }
  const applied = await applyPlan(fs, plan);
  if (!applied.ok) return { ok: false, reason: `The guide wasn't created: ${applied.blockedBy} (${applied.reason})` };
  return { ok: true, folder: GUIDE_FOLDER, fs };
}

export interface OpenGuideDeps<Opened> {
  /** The folder the guide was made in last time, if Studio made one. */
  remembered: () => Promise<string | null>;
  remember: (folder: string) => Promise<void>;
  /** Opens a course folder as it is; null when it isn't there any more. */
  open: (folder: string) => Promise<Opened | null>;
  /** Makes the guide in a folder the lecturer picks: the course opened and its folder, the reason nothing was made, or null when they cancelled. */
  make: () => Promise<{ opened: Opened; folder: string | null } | { reason: string } | null>;
}

/**
 * Open the Studio guide (STU-0357, STU-0358): the guide Studio made before, as it is, while its folder is still
 * there; otherwise a new one, remembered for next time. The reason when nothing was made, null when the lecturer
 * cancelled.
 */
export async function openGuide<Opened>(deps: OpenGuideDeps<Opened>): Promise<Opened | { reason: string } | null> {
  const before = await deps.remembered();
  if (before !== null) {
    const opened = await deps.open(before);
    if (opened !== null) return opened;
  }
  const made = await deps.make();
  if (made === null || "reason" in made) return made;
  if (made.folder !== null) await deps.remember(made.folder);
  return made.opened;
}
