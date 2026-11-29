# 0073. Added files are copies, and nothing changes through a link

**Status:** Accepted
**Date:** 2026-11-29
**Builds on:** [0004](0004-plan-then-apply.md), [0032](0032-undo-history-and-the-bin.md)

## Context

Leigh, 2026-11-29: "For studio can we ensure when we add a file from the file system that we copy it to the working location. That way deletes only work on the copied version and never the original."

An audit of every way a file reaches a course found that each one already writes the file's bytes into the course folder through a plan: an upload on a lecture or lab, a drop on a week, a card picture, a picture in a lab step, an attachment, a My files drag, Load a course from a folder of material, a library pick (borrow and compose), and the library copied into Tutors. The original is only read. No path links or moves a lecturer's file.

Two gaps remained, both about links a lecturer made in their own course folder by hand:

- **A linked folder.** If `topic-02` in the course is a link to `~/my-material`, removing `topic-02/slides.pdf` renamed the lecturer's own file out of `~/my-material` into the course's bin. A write there landed in their folder too.
- **A linked file, or a file with a second name.** Writing `course.md` when it was a link to `~/notes.md` wrote through the link and changed the lecturer's file.

## Decision

- **Every add stays a copy** (STU-0373). Removing what was added moves only the course's copy to `.tutors-bin` (STU-0374). The in-memory file system keeps its own copy of the bytes it is given and hands out copies, as a disk does, so tests can't pass by sharing one array.
- **No change through a linked folder** (STU-0375). The Tauri commands that write, move and remove (`fs_write`, `fs_move`, `fs_remove`) and the node adapter refuse a path when any folder on the way to it is a link, and name that folder. Reading through a link is still allowed, so a course with linked folders opens and builds as before. The link itself may be moved to the bin: only the link moves.
- **A write replaces, never writes through** (STU-0376). A file is written beside its path and renamed over it. A link standing there is taken away first; a file with another name elsewhere keeps that name's contents.
- Opening an existing Tutors course still edits that folder in place: it is the lecturer's course, and Remove there only ever moves into its own bin.

## Consequences

- A lecturer who keeps a week as a link to a shared folder can read and publish it in Studio but can't change files inside it from Studio; the message says which folder is a link.
- A write leaves a hidden `.<name>.studio-<pid>` file for a moment beside the file it replaces.
- On Windows, links need Developer Mode or an administrator to make; the Rust tests skip where they can't make one, and the node tests use junctions for folders.
