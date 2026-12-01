import { HOME_WORDS } from "../../domain/welcome.ts";

export interface CourseParentDeps {
  /** Studio's home folder, null while none is set. */
  home: () => Promise<string | null>;
  setHome: (folder: string) => Promise<void>;
  /** A folder the lecturer picks in the system's chooser, or null when they cancel. */
  choose: (title: string) => Promise<string | null>;
}

/**
 * The folder a new course's own folder is made in. A place the lecturer picked for this course wins
 * (STU-0464); otherwise the home folder, with no chooser (STU-0462); with no home yet, the folder the
 * lecturer picks once becomes home (STU-0463). Null when they cancel that chooser.
 */
export async function courseParent(deps: CourseParentDeps, elsewhere?: string): Promise<string | null> {
  if (elsewhere !== undefined) return elsewhere;
  const home = await deps.home();
  if (home !== null) return home;
  const chosen = await deps.choose(HOME_WORDS.chooser);
  if (chosen === null) return null;
  await deps.setHome(chosen);
  return chosen;
}
