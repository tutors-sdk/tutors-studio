# 0076. A queue of work for the helper, each task remembering where it was asked

**Status:** Accepted
**Date:** 2026-11-30
**Builds on:** [0004](0004-plan-then-apply.md), [0023](0023-the-companion-answers-when-asked.md), [0075](0075-the-assistant-sees-the-screen-and-writes-into-the-open-page.md)

## Context

Leigh, 2026-11-30: "For studio I'd like a queue of work for the agent to do. So if I'm on a screen and I ask it to build out notes I want to be able to move to another screen and ask it to do more work and effectively have a queue that I can build and check on with the context and location preserved."

After ADR 0075 the helper could see the screen and write into the page open in an editor, but one request at a time: the panel waited for the answer, and writing went into the editor only if it was still open. A lecturer asking a model on a laptop to fill in a week's notes sat and watched it think.

## Decision

- **Asking adds to a queue and returns at once** (STU-0396). The helper's Ask and "Write it in the page" put the request at the end of the helper's queue; the box is free again straight away, and the lecturer can go to any screen, course or page and ask for more.
- **One task at a time, in order** (STU-0397). The assistant answers one request after another, so a model on this computer is never asked for two things at once and the lecturer's own order holds.
- **Each task keeps where it was asked** (STU-0398). With the request the queue keeps a `TaskPlace` (`src/domain/work-queue.ts`): the course's folder and title, the week or item selected and its trail, the screen, and the page open in an editor with which editor it was; and the assistant's context as it stood then, the page's words and selection included. A task runs with that context wherever the lecturer is by the time its turn comes.
- **Checking on it** (STU-0399). The helper's panel lists every task, oldest first, with what was asked, where ("Writing in Web Development 2 › Week 2: Layout › Flexbox") and how it stands: next, waiting with how many ahead, working, the answer, what the editor said, or why it couldn't. With the panel closed, a line beside the helper counts what is working, waiting, ready to put in, or finished and not yet read ("1 working, 2 waiting"). "Clear finished" lets go of the finished ones; a waiting task can be taken out (STU-0405).
- **Writing lands in its own page, never another** (STU-0400, STU-0401). Writing that finishes while its page is open in an editor goes in at once, as ADR 0075's one undoable change. Writing that finishes while the lecturer is elsewhere waits, "ready", and goes into the editor the next time that page opens there, by any route. **Go there** (STU-0402) opens the course again if another is open, selects the week or item, and opens the page in the editor it was asked from, so the writing goes in on arrival. Nothing is written to the course: the lecturer still saves and accepts a plan (ADR 0004).
- **When the page moved on** (STU-0403, STU-0404). With the same editor still open and the page unchanged, the words go exactly where they were asked (in place of the selection, or as the page). Otherwise: writing asked for selected words goes in place of those words if they are in the page exactly once, else nothing goes in, the task says why and keeps the writing to copy; writing asked for the whole page goes in, and the sentence beside Undo says the lecturer changed the page after asking, so Undo brings back their version.
- **A failure stops one task, not the queue** (STU-0406): the task says why in the assistant's own sentence (not allowed to read this course, no key, Ollama not running) or "Something went wrong with this one…", and the next task starts.
- **No new port.** The queue is `WorkQueue` in `src/application/companion/work-queue.ts`, over the `CompanionPort` each task captured when it was asked. Editors still hand the helper an `OpenPage` (`EditorOnScreen`) while on screen; `read` now returns where the selection was (`at`) and `put` takes it back, so two requests from one page each keep their own selection. `HelperOnScreen` holds the queue and `HelperRoutes` (open a course by folder, select, open a page) for Go there.

## Amendment, 2026-11-30: a side panel, and one request at a time everywhere

Leigh, 2026-11-30: "The queue is not visible or easy to see lets add a dedicated queue capability so a user can see it, perhaps a side panel?" and "it also looks like the AI tool tries to do things in parallel so the 2nd action fails, set a cap of 1 action at a time and hence the queue concept".

- **A Work queue button and side panel** (STU-0433). The bar at the top of every screen has a Work queue button beside Your library while AI assistance is on; it opens the queue in a side panel of its own (`QueuePanel.svelte`), docked as a third column beside the course, as wide as the contents, or lying over the page from the right when the window has one column. With AI assistance off, the button and panel are gone with the helper (STU-0413).
- **The button counts** (STU-0434) what is working, waiting, ready to put in, and finished since the lecturer last looked in the helper or the panel.
- **The first request opens it** (STU-0435), once per window, so the lecturer sees where the work went; after that it stays as they leave it.
- **Order in the panel** (STU-0436): now and next first, in the order asked, then the finished, newest first, with Clear finished.
- **One request to the assistant at a time, whichever asked** (STU-0437). The helper's queue was already one at a time, but the other "Ask your AI agent" buttons (titles and order, lab steps, outcomes, notes) went straight to the assistant, so a second request could reach a model on a laptop while it was still answering the first, and fail. Every assistant in the window is now made through one `AssistantLane`, `windowLane` (`src/application/assistant-lane.ts`, wrapped in `src/main.ts` with `oneAtATime`): every request waits for the one before it, success or failure, and the side panel says how many requests from other AI buttons are in line. A button pressed while the queue works shows its own "working" state a little longer; nothing fails for being second.

## Consequences

- The queue lives in the window: closing Studio lets it go, and a task already being worked on can't be stopped, only left to finish. Neither was asked for; both can follow if lecturers want them.
- Writing for a page waits in memory until that page opens again. A lecturer who never goes back can copy it from the queue, or clear it.
- Answers to questions are read in the queue; an answer's own button (Open Check and publish and the like) shows only on the screen it was asked from, so it never acts on another course.
