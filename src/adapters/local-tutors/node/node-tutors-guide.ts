import { existsSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import type { TutorsGuidePort } from "../../../application/ports/tutors-guide.ts";
import { GUIDE_PORT, GUIDE_PORTS, STUDIO_HOME } from "../../../domain/guide.ts";
import { mergeLibraryVisits, type ReaderVisit } from "../../../domain/library-tutors.ts";
import { serveFolder } from "./serve-folder.ts";

/**
 * The Studio guide in Tutors for the headless CLI and the scenarios (ADR 0078): `built` is the guide's build
 * (its tutors.json and the rest), or null for a copy of Studio that carries none. With no Tutors window,
 * `home` holds the reader's home page list as the Tauri side leaves it in the window's storage.
 */
export function nodeTutorsGuide(
  built: string | null,
  home: { visits: ReaderVisit[] } = { visits: [] },
): TutorsGuidePort & { home: { visits: ReaderVisit[] }; server: Server | null } {
  let before: string[] = [];
  let served: { server: Server; port: number } | null = null;
  const port: TutorsGuidePort & { home: { visits: ReaderVisit[] }; server: Server | null } = {
    home,
    server: null,
    async serve() {
      if (built === null || !existsSync(join(built, "tutors.json"))) return null;
      if (served === null) served = await serveFolder(built, GUIDE_PORT, { cors: true }, GUIDE_PORTS);
      port.server = served.server;
      return served.port;
    },
    async list(_link, guide) {
      const merged = mergeLibraryVisits(home.visits, [guide], before, new Date().toISOString());
      home.visits = merged.visits;
      before = merged.ids;
    },
    // The page of Studio's own that lists the guide in a browser: here the list is kept as that page leaves it.
    async browserHome(link, guide) {
      await port.list(link, guide);
      return `${link.replace(/\/$/, "")}${STUDIO_HOME}`;
    },
  };
  return port;
}
