import type { TutorsContentPort } from "../../../application/ports/tutors-content.ts";

/**
 * The writing of every Tutors card's course as this build of Studio carries it (ADR 0081, STU-0517): one file per
 * course beside this one, each an asset of the app, fetched from the app itself when one of its cards is added.
 */
const urls = import.meta.glob("./content/*.json", { query: "?url", import: "default", eager: true }) as Record<string, string>;

/** The content Studio carries; `download` is the platform's, given by main.ts. */
export function bundledTutorsContent(download: TutorsContentPort["download"]): TutorsContentPort {
  return {
    async writing(course) {
      const url = urls[`./content/${course}.json`];
      if (url === undefined) throw new Error("this build of Studio doesn't carry it");
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Studio couldn't read it (${response.status})`);
      return response.text();
    },
    download,
  };
}
