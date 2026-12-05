# 0079. A starter wizard first: topics as cards, pictures and icons, PDFs up front

**Status:** Accepted
**Date:** 2026-12-03
**Builds on:** [0012](0012-shape-from-pattern-and-calendar.md), [0024](0024-course-book-and-advanced-mode.md), [0041](0041-reference-courses-and-one-template.md), [0071](0071-guided-building.md), [0077](0077-a-welcome-on-first-install.md)

## Context

Lecturer feedback relayed by Leigh, 2026-12-03, pointing at tutors.dev/course/tutors-starter-course and github.com/tutors-sdk/tutors-starter as "two of the most basic courses for an onboarding route for new lecturers where we aim to keep topics at the highest level". It asked Studio to limit the learning objects to the bare minimum to start with, to show pictures (png, jpeg) for every learning object from the outset in the same card the reader shows, to offer a visual Iconify picker when icons are used instead, to make PDFs for talks and some labs prominent, and to talk about topics rather than weeks ("Many of my courses have 2 or more topics per week, and some long lived topics persist the full semester"). Leigh: "a wizard flow is essential here for such a user rather than editor and rearranging content".

Until now New course asked for weeks: a reference course, a template or a shaped week, each making one topic per teaching week inside units, with lectures, labs and readings as empty starters. Card pictures could be set only after the course existed, one card at a time, and were named, not shown.

## Decision

- **New course opens on the starter wizard** (STU-0478) unless the lecturer works in Advanced mode (ADR 0024). "More ways to start a course" leads to the existing New course screen, and that screen leads back with "Start a simple course instead". `src/ui/components/StartCourse.svelte` chooses; `StarterWizard.svelte` is the wizard.
- **Four steps**: the course (name, lecturer, its card's picture or icon); its topics, as a row of cards; what is in each topic; and a check showing the whole course as Tutors' cards before Create. The words are in `src/domain/starter-course.ts` and speak of topics, never weeks (STU-0490).
- **Topics at the top level** (STU-0479): `topic-NN-<title>/` folders at the course root, as tutors-starter has them, with no units, no side unit and no calendar. The course root files are tutors-create's (`courseRootFiles`), through `CourseRulesPort.newCourseFiles` with the new `starter` answer.
- **Three things to start with**: Slides (PDF), a Talk, `talk-NN-<title>/`, holding the one PDF (STU-0482); a Lab sheet (PDF), a Tutorial, `tutorial-NN-<title>/` (STU-0484); and a Link, a Web link, `web-NN-<title>/weburl` (STU-0485). A PDF can be chosen or dropped on its card; anything else is refused (STU-0486). A lab sheet is a Tutorial, not a lab folder, because a lab with a picture shows its steps and ignores a PDF beside them (docs/course-files.md), while a Tutorial is one PDF opened in the viewer with its own card picture. Labs with steps, notes, archives, videos and quizzes stay in the course editor.
- **Pictures and icons from the start** (STU-0480, STU-0481, STU-0488). Every card, the course's included, can take a picture (copied into its folder under a plain name, the course's icon taken out of properties.yaml) or an icon (written to the card's settings, or properties.yaml for the course). The wizard draws each card with what Tutors will show: the picture, the icon, or the usual icon for its kind, on the reader's resource tints.
- **Icons are bundled** (STU-0483): `src/domain/icon-data.ts` holds 70 icons of Iconify's Fluent Color set (MIT, Microsoft), the family tutors-create writes into a new course, as SVG bodies generated from @iconify-json/fluent-color 1.2.21. They are drawn as data: images, which the window's content policy already allows, so the picker works with no network and Studio takes on no dependency. A card can hold any Iconify name; the picker offers these.
- **Nothing is written until Create** (ADR 0004): the wizard's answers become one plan through `planNewCourse`, whose summary names the topics and cards. A starter course checks with no errors once each set of slides has its PDF (STU-0489); a set without one is the usual "This Talk has no slides" in Check, which the guided upload button answers.

## Consequences

- The course a beginner makes has the shape of tutors-starter, not of Studio's reference courses. Studio elsewhere still says "week" for a topic; changing that everywhere is the next step.
- The guide (ADR 0071) is not offered after the wizard, which has already asked for the material; it stays on the course home.
- More icons are a regeneration of `icon-data.ts`; searching all of Iconify would need the network and a content-policy change.
- tutors.dev/create builds the same course shape on the web, as a .zip of its structure with no PDFs. Load a course opens that .zip as it is, and the folder it unzips into, so a course started on the web carries on in Studio (STU-0560, STU-0561). Reading the zip is a `CourseRulesPort` job, beside reading exports, so no new port or adapter.
