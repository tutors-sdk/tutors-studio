import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { GuideFile, GuidePort } from "../../../application/ports/guide.ts";

/** The guide in this clone of Studio: `guide/` at the repository's root. */
export const GUIDE_SOURCE = resolve(import.meta.dirname, "../../../../guide");

/**
 * The Studio guide read from a folder on disk (ADR 0072): what `headless new <parent> --guide` makes, and what
 * the tests check. A folder that isn't there holds no guide.
 */
export function nodeGuide(folder: string = GUIDE_SOURCE): GuidePort {
  return {
    async files() {
      if (!existsSync(folder)) return [];
      const found: GuideFile[] = [];
      const walk = (dir: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (entry.isFile()) found.push({ path: relative(folder, full).split("\\").join("/"), content: new Uint8Array(readFileSync(full)) });
        }
      };
      walk(folder);
      return found;
    },
  };
}
