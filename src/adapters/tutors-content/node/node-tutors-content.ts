import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { TutorsContentPort } from "../../../application/ports/tutors-content.ts";

/** The content Studio carries, from the repository root (`pnpm bundle cards` writes it; ADR 0081). */
export const CARRIED_CONTENT = "src/adapters/tutors-content/bundled/content";

/**
 * The cards' content for Studio's command line (ADR 0081): each course's writing from a folder of content files
 * (`<folder>/<course>.json`, as `pnpm bundle cards` writes them), and its files downloaded with Node's fetch.
 */
export function folderTutorsContent(folder: string, timeoutMs = 60_000): TutorsContentPort {
  return {
    async writing(course) {
      try {
        return await readFile(join(folder, `${course}.json`), "utf8");
      } catch {
        throw new Error(`there is no ${course}.json in ${folder}`);
      }
    },
    async download(url) {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}
