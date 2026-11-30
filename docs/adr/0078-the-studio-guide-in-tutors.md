# 0078. The Studio guide on Tutors' home page

**Status:** Accepted
**Date:** 2026-11-30
**Builds on:** [0045](0045-the-tutors-reader-inside-studio.md), [0068](0068-the-library-in-tutors.md), [0072](0072-the-studio-guide-as-a-tutors-course.md)

## Context

Leigh, 2026-11-30: "I also want the course that was built for studio to be a default course that when they open the in built Tutors they can see it."

The Studio guide (ADR 0072) opens in Studio, but the Tutors inside Studio starts with an empty home page: it lists only the courses read there before, and the library once the lecturer shows it (ADR 0068). A lecturer opening Tutors for the first time sees nothing to click.

## Decision

- **Studio carries the guide already built** (STU-0427). `pnpm bundle guide` builds `guide/` from a copy with the generator `tutors-bundle.json` pins, into `src-tauri/resources/guide/`. `tauri.reader.conf.json` puts it in the installer beside the reader, as `guide/`. The release and the desktop journeys run it before the app is built. Nothing is built on the lecturer's computer, so the guide is there at once, even without the Tutors tools.
- **A new driven port, `TutorsGuidePort`** (`serve`, `list`), given to `createLiveTutors` as `guide`:
  - The Tauri adapter calls `tutors_guide_serve` and `tutors_guide_list` in `src-tauri/src/library_tutors.rs`.
  - The Node adapter (`local-tutors/node/node-tutors-guide.ts`) serves a build folder for the scenarios.
  - `serve` serves the build once, on 127.0.0.1 only, on the first free port from 8290 to 8299, with the CORS header a course has. It answers null when this copy carries no build (STU-0428).
- **Listed whenever Tutors' home page opens** (STU-0426). Every `home()`, whether from the start screen, Settings, the Tutors window or the library, serves the guide and lists it there. Courses are listed with the same script as the library, keyed by `studioGuide` instead of `studioLibrary`, so:
  - each listing leaves the other's courses alone (STU-0429);
  - a guide served on another port replaces its old entry (STU-0431).
  - Listing never stops the home page opening.
- **Listed in the browser too** (STU-0432). With the Tutors window off (the default since ADR 0077), Tutors opens in the lecturer's browser, where Studio can run no script. The reader's storage belongs to its address, so the reader inside Studio answers one page of Studio's own, `/studio-home`. It runs the same list script, then goes on to the home page. `TutorsGuidePort.browserHome` sets that page's list (Rust `tutors_guide_home`) and gives the address to open. Nothing in a title can close the page's script. A developer's own reader (Advanced) opens at its home page as before, without the guide, since Studio doesn't serve it.
- **Served when a course is shown** (STU-0430). `start()` serves the guide too, so a guide listed before still opens from Tutors' Home when the window was opened on a course.
- It works with a developer's own copy of Tutors too, since the script runs in whichever reader the window shows.

## Amendment, 2026-11-30: Open the Studio guide opens it in Tutors

Leigh: "open the studio guide navigates to my file browser not to the tutors installed", then "we get a server error when we open a lab in tutors".

- **Open the Studio guide** shows the guide Studio carries in Tutors, in the window or the browser as Tutors opens, with no folder asked for (`LiveTutorsPort.guide`, STU-0441). The reader lists a course on its home page once it has been read there. A copy with no built guide says so and opens nothing (STU-0442). The editable copy of ADR 0072 moves to **Change a copy of the guide**.
- **Lab steps inside their lab** (STU-0443). The generator 5.3.0 takes a lab step's name from the first dot of its whole path, so building in `.cache/` gave every step an address outside its lab, and the reader failed with a server error on every lab. `pnpm bundle guide` now builds in a dot-free folder of the system's temporary folder, and it refuses a build whose lab steps are not inside their labs (`stepsInPlace`). tutors-mono-repo main already takes the name from the file name. The Tutors tools Studio bundles are built from that source, so courses built by an installed Studio are not affected.

## Consequences

- The installer grows by the guide's build, about 3.5 MB.
- The guide in Tutors is the guide as built at release. The copy a lecturer makes with **Open the Studio guide** is separate and theirs to change.
- `pnpm tauri dev` lists the guide once `pnpm bundle guide` has been run (debug builds look in `src-tauri/resources/guide`). `TUTORS_GUIDE` names another build.
