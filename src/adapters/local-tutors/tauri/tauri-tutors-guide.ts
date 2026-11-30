import { invoke } from "@tauri-apps/api/core";
import type { TutorsGuidePort } from "../../../application/ports/tutors-guide.ts";

/** The Studio guide in Tutors, in the app (ADR 0078): served and listed by Studio's Rust side (src-tauri/src/library_tutors.rs). */
export const tauriTutorsGuide: TutorsGuidePort = {
  serve: () => invoke<number | null>("tutors_guide_serve"),
  list: (link, visit) => invoke("tutors_guide_list", { link, visit }),
  browserHome: (link, visit) => invoke<string>("tutors_guide_home", { link, visit }),
};
