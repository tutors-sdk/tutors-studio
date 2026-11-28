# 0072. The Studio guide as a Tutors course

**Status:** Accepted
**Date:** 2026-11-28
**Builds on:** [0004](0004-plan-then-apply.md), [0041](0041-reference-courses-and-one-template.md), [0054](0054-the-front-door.md)

## Context

Leigh, 2026-11-28: "I'd like a comprehensive set of notes for how to use studio BUT I want it as a tutors course. Consider it the default course within the studio so they can see how it works. This should include ALL of the capability of the tutors-reference-course including code examples, marp, mermaid, markdown etc. So it needs to be a deployable course but have screenshots and a path for a normal user and an advanced user showing how we configure AI and how we use a dev version of tutors. I will need to record videos to link into it."

The guides in `docs/guides/` are markdown on GitHub. A lecturer reads them outside Studio and never sees a course made the way the guides describe.

## Decision

- **The guide is a Tutors course in `guide/`.** Nine weeks: welcome and the two paths, a first course, adding and writing, arranging, checking and publishing, the term and the library, the advanced path (Advanced mode, AI agents and MCP, a development copy of Tutors, the command line), a showcase of everything Tutors shows, and help. A tenth week, for the course team, is hidden (`ignore`) and lists the videos to record.
- **Every kind of learning object the reference course holds** (STU-0362): topics, units, side units, talks with PDFs and Marp, labs with steps, notes, panel notes, panel talks, panel videos, videos, podcasts, notebooks, web links, GitHub links, archives, quizzes, tutorials and a whiteboard, plus Mermaid, KaTeX, code in many languages, `[[toc]]`, icons, `order:` and companions.
- **It passes Tutors' checks with no findings** (STU-0361). A test validates `guide/` with the same rules Studio uses, so a change that breaks it fails CI.
- **Screenshots come from the real app.** `scripts/guide-shots.ts` retakes the browser-preview pictures from a fresh preview; the few screens that exist only in the desktop app were taken through tauri-driver and are listed in that script.
- **Videos are placeholders** marked `> 🎬 **Video to come: …**` and `<!-- VIDEO: name -->`. The hidden week lists each slot and how to put a video in. A page that plays a video carries no placeholder (STU-0364).
- **Studio carries the guide** (STU-0356 to STU-0359). A new driven port, `GuidePort`, lists the guide's files:
  - `guide/bundled` reads them from the build with Vite's `import.meta.glob`, so the app and the browser preview carry the guide without a network or a resource folder;
  - `guide/node` reads them from `guide/` for the command line.
- **Open the Studio guide** on the start screen makes the guide through one plan (`planGuideCourse`), in a folder called `tutors-studio-guide` inside a folder the lecturer picks, remembers that folder (`guideFolder` in the settings) and opens it there each time after. If the folder has gone, Studio makes the guide again. A notice says its changes touch none of the lecturer's own courses.
- `pnpm headless new <parent> --guide` makes the guide without a window (STU-0360).
- **The guide on GitHub Pages.** `pnpm front-door` builds `guide/` with tutors-lite, at the version `tutors-bundle.json` pins, into `_site/guide/`, beside the front door. tutors-lite writes links out of the course as `./https://…` and its stylesheet and icon as `/global.css` and `/favicon.ico`; the front door rewrites those so the pages work under `/tutors-studio/guide/`.

## Consequences

- The bundle grows by about 2.6 MB, mostly screenshots and the sample PDFs.
- The Tutors reader at tutors.dev opens a course by one path segment (`/course/<id>`), so a course hosted under a path, as on a GitHub Pages project site, can't open there. The guide is published as a tutors-lite website instead; a Netlify site for it would open in the reader.
- The standard `netlify.toml` build (`tutors-create@^5.4.0 validate`) can't run until `@tutors/tutors-create` 5.4.0 is on JSR. The guide is checked by Studio's own copy of the rules meanwhile.
- A screen change makes the guide's pictures stale. Run `npx tsx scripts/guide-shots.ts` after one.
