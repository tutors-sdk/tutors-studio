# 0075. The assistant sees the screen, and writes into the page that is open

**Status:** Accepted
**Date:** 2026-11-29
**Builds on:** [0004](0004-plan-then-apply.md), [0005](0005-assistant-port-model-agnostic.md), [0006](0006-remote-assistants-per-course-opt-in.md), [0023](0023-the-companion-answers-when-asked.md), [0026](0026-plain-writing-with-tiptap.md)
**Amends:** [0023](0023-the-companion-answers-when-asked.md) (what the companion sends)

## Context

Leigh, 2026-11-29: "I'd also like to ensure AI assistance gets contextualised to the screen it's on. I'd envision me about to write a skeleton for a markdown file and ask the assistant to write something. Here the agent's response should go into the text area."

Until now the companion sent the assistant the question, the screen's title and the checker's sentences, and never a page's content (ADR 0023). It could talk about a page but not see it, and its answer only ever appeared in the helper's own panel. A lecturer who had sketched a page's headings had to copy an answer across by hand.

## Decision

- **The assistant is told where the lecturer is** (STU-0387): the course's title and the week and item on screen (`trailTo` in `src/domain/course-map.ts`, through sections inside a week), as well as the screen.
- **While a page is open in an editor, the assistant gets the page** (STU-0388): its title and its words as they stand in the editor, unsaved words included, and the words selected. The settings between `---` lines at the top stay out. A page that isn't open is still never sent. This amends ADR 0023's "a page's content is never sent". Claude still gets nothing from a course the lecturer hasn't allowed it to read (ADR 0006); a model on this computer sends nothing off it.
- **The helper offers to write into the page** (STU-0389). With an editor open (the plain editor or the markdown editor) the helper asks "What should I write in …?", offers "Fill in each heading", "Write an introduction" and "Add a short summary at the end", and its button is "Write it in the page"; Ask is still there for a question.
- **What goes in, and where** (`src/domain/page-writing.ts`). With words selected, the assistant answers only the Markdown that replaces them, and it goes in their place (STU-0390). With none, it answers the whole page, the lecturer's headings, sentences, code and links kept (STU-0394), and that becomes the page's writing, the settings at the top kept as they are. A fence wrapped around the whole answer is taken off.
- **It is one change in the editor, never a write** (STU-0389). The editor puts the words in as one step of its own history (`isolateHistory` in CodeMirror, one transaction in TipTap), says who wrote it, and shows Undo beside that sentence; Ctrl+Z works too. Nothing reaches the course until the lecturer saves and accepts the plan (ADR 0004). If the assistant's page has lost a heading the lecturer wrote, the sentence names it (STU-0393).
- **When it can't, the page stays as it was** (STU-0391): the helper says why, in the assistant's own sentence (no key, not allowed to read this course, Ollama not running) or "The assistant gave nothing to put in the page". With no assistant chosen, the helper offers no writing and says where to choose one (STU-0392).
- **No new port.** `DraftKind` gains `"page"`, drafted from the brief `describeWrite` makes, with its own system prompt `WRITE_PAGE_SYSTEM`. Claude gets room for a whole page (16,000 tokens); Ollama gets an 8,192-token context. `CompanionPort` gains `write(request, context)`, which returns words and writes nothing. Editors hand the helper an `EditorOnScreen` (`src/ui/page-on-screen.ts`) while they are on screen.

## Consequences

- With Claude chosen and allowed, the page open in an editor leaves the computer when the lecturer asks the helper anything, not only when they ask it to write. The per-course permission already covers it: Claude may read that course.
- A small model on a laptop can drop a heading or rewrite a sentence it was told to keep. The page is one Undo away, the heading it dropped is named, and nothing is saved until the lecturer saves.
- Other text areas (lab notes, module description, quiz questions) keep their own "Ask your AI agent" buttons; writing into them from the helper can follow the same `EditorOnScreen` shape.
