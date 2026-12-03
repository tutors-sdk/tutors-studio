import type { TutorsContentPort } from "../../../application/ports/tutors-content.ts";

/** The cards' content from memory, for the tests (ADR 0081): writing by course, files by address; any other address fails. */
export function memoryTutorsContent(writing: Record<string, string>, files: Record<string, string | Uint8Array>): TutorsContentPort & { downloaded: string[] } {
  const downloaded: string[] = [];
  return {
    downloaded,
    async writing(course) {
      if (!(course in writing)) throw new Error("this build of Studio doesn't carry it");
      return writing[course];
    },
    async download(url) {
      downloaded.push(url);
      const got = files[url];
      if (got === undefined) throw new Error(`404 for ${url}`);
      return typeof got === "string" ? new TextEncoder().encode(got) : got;
    },
  };
}
