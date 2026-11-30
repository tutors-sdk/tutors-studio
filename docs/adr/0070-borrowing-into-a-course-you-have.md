# 0070. Borrowing into a course you have, and a library that remembers

**Status:** Accepted
**Date:** 2026-11-28
**Builds on:** [0004](0004-plan-then-apply.md), [0061](0061-the-library.md), [0062](0062-composing-a-course-from-the-library.md)

## Context

Leigh, 2026-11-28, after adding a library and picking from it: "it should be usable in any course that I have rather than a brand new course. When I go back in after I add a library it does the add / scan again, can we cache it? From a UI perspective I should be able to 'import a module' from a known course and have it wire in but more importantly copy the course content into the right folder locally."

ADR 0062 made picks into a new course only, and left "adding library items to an existing course" as a later step. The Library screen also looked through every library folder each time it opened, which takes minutes over a large folder.

## Decision

- **Your library on every screen** (STU-0335). The bar at the top of every screen has **Your library** beside Back and Home. Opened while a course is open, the library adds picks to that course; opened from the start screen, it makes a new course from them, as before.
- **Picks go where the lecturer says** (STU-0332). With a course open, a ready course lends whole units as well as weeks and items. Each pick shows a **Goes in** list drawn from the open course's map:
  - a unit: a new unit at the end of the course;
  - a week: a new week at the end of the course, a unit's next week, or into a week, whose items it joins;
  - an item: a week, or the module's own unit.
- **One plan, applied to the open course** (STU-0333). `planBorrow` reads the library and the course, and copies each pick in under the next free number of its kind (`copiedName`, ADR 0062), so nothing already in the course is overwritten. The plan carries a copy notice, as compose plans do. It is applied through the course's own `apply`, so it is in Changes and can be undone (ADR 0004).
- **Credits kept across borrows** (STU-0334). Each copy is added to `.tutors/sources.json`, keeping what is there. The Borrowed material page is rewritten from the whole record: wherever an earlier borrow put it, else in the module's own unit, else at the top of the course.
- **The library remembers** (STU-0328 to STU-0331). What a complete look finds is kept in the settings (`libraryFound`, with when Studio looked). Opening the library shows it at once and says when Studio last looked; **Look again** looks through every folder. Adding a folder looks only in it, and taking one out drops what was found there. A look the lecturer stopped isn't kept, because it didn't see everything.
- `pnpm headless borrow <course folder> --from <library folder> --pick "<course>:<item>@<folder in the course, or end>"` does the same as the app.

## Consequences

- The remembered library can be out of date when a course in a library folder changes outside Studio. Borrowing always reads the files as they are now, so a stale list never copies old content. Look again refreshes the list.
- Updating a copy from its original, which the sources record makes possible, is still a later step.

## Amendment, 2026-11-30: the library inside a week, and any course as the target

Leigh, 2026-11-30: "the ability to add a section from a course is not naturally in the flow, in my weeks I should have an option to browse my library and search (using index search by name) for content that is relevant and hence use it", and "add to only shows the last course used it should allow me pick any course from that menu".

- **Add from your library on every week** (STU-0445 to STU-0448). A week's page has a folded **Add from your library** panel. It reads what Studio remembered of the library (STU-0328) and builds an index of every week and item of the ready courses (`libraryIndex`, `src/domain/library-search.ts`); a whole unit isn't offered, since it can't go into a week. Typing searches it by name: each word typed must start a word of the item's title or folder name, or of its kind, week or course, and items whose own title starts with the words come first (`findInLibrary`, at most 25). **Add to this week** asks `planBorrow` for a plan with the week as the place, shown in the week's plan box; accepting it applies it through the course, so it is in Changes as any borrow is. When Studio has never looked through the library, the panel says so and offers to look now; when the library has no folders, it points to Your library.
- **Add picks to any course** (STU-0449). The library screen has **Add picks to**: a new course, or any course in the start screen's list, with the open one selected. Choosing a course opens it behind the library; choosing a new course closes the open one. What was picked so far is kept (`repicked`): into a course, each pick keeps its place when the course has it, else the first place there is; into a new course, a week becomes the next week and an item goes in week 1.
- `pnpm headless library <folder> --find "<words>"` prints the same matches, each with the `--pick` that borrows it.

## Amendment, 2026-11-30: sound parts of a course with problems, and links to other courses

Leigh, 2026-11-30: "courses that have issues with them cannot select items from it lets ensure we can pick from any course that has valid sub elements", then, after adding from a portfolio course, "Instead it links me directly to it" and "it only allows me pick the top level again ... I might only want a lab or a talk out of it".

- **A course with problems still lends its sound parts** (STU-0450 to STU-0452; STU-0263 and STU-0270 retired). Each library item carries how many error findings are in its folder or below it (`itemsOf(tree, findings)`). Only an item with none can be picked, in the library and in a week's library search; one with problems shows how many. A pick that has problems in it (from a list read before the course changed, or the headless command) is refused with `heldBack`, and nothing is copied. Sharing still needs the whole course ready (ADR 0063).
- **A link to another course is that course's card, not material** (STU-0453 to STU-0455). A portfolio's cards are web items whose `weburl` opens another Tutors course (`…/course/<id>`, `courseLinkOf`). Copying one copies only the link, which is what Leigh saw. The library now reads each web item's address: a course link is shown as one and can't be picked, and nor can a week or unit holding one, since it would copy the link too. When the library holds the course a link opens (`linkedCourse`: its folder's name, or a name the id ends with, as `edeleastar-patterns` ends with `patterns`), the link offers **Pick from** that course, which opens its weeks, lectures and labs to pick one by one.
- A remembered library (STU-0328) from before this change has no counts or links, so it would offer what can't be copied. The remembered library now records how it was read (`reading`, `LIBRARY_READING` = 2); one read before is set aside, and Studio looks through the folders again.

## Amendment, 2026-11-30: Insert into course saves at once

Leigh, 2026-11-30: "See the Plan does not describe the act of saving, when I click it it then asks me to make the change or change something. Update the label to say Insert into Course and then have that save it by default."

- **Insert into course** (STU-0459; STU-0333 retired) replaces **See the plan**. The list it sits under already says what will change: each pick, the course it comes from, and where it goes, with the sentence that Studio copies it. Pressing it is the lecturer accepting that change, so Studio plans it and applies it in one step, through the course's own `apply`. It is in Changes as before and can be put back from there (ADR 0004 still holds: nothing writes except an accepted plan, and the plan is the one `planBorrow` makes). A pick the plan refuses (a problem in it, a link to another course) is said under the list and nothing is copied.
- **Add to this week** in a week's library search does the same (STU-0460; STU-0447 retired): it copies the find into the week and saves, says what it copied, and points to Changes.
