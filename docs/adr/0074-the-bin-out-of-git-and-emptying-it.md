# 0074. The bin out of git, and emptying it

**Status:** Accepted
**Date:** 2026-11-29
**Builds on:** [0004](0004-plan-then-apply.md), [0021](0021-handing-off-through-the-computers-git.md), [0032](0032-undo-history-and-the-bin.md), [0073](0073-added-files-are-copies.md)

## Context

Leigh, 2026-11-29, asked what the bin is, and said yes to leaving it out of git and adding a way to empty it.

The bin (`.tutors-bin/`, ADR 0032) is left out of publishing, because Tutors skips folders that start with a dot. But it was committed by the git hand-off like any other folder, so whatever a lecturer removed reached the course's repository. And nothing ever emptied it.

## Decision

- **Out of git** (STU-0381, STU-0382). Every course Studio makes has `/.tutors-bin/` in its `.gitignore`: the course-rules adapter adds it to the `.gitignore` tutors-create writes (vendor is unchanged; the line should go upstream). The standard setup, `ignore-build` and the push gate treat the bin like `json/`: a push is refused until `.gitignore` leaves out both, and the plan that adds them adds whichever is missing.
- **A bin committed before** (STU-0383). The push runs `git rm -r --cached --ignore-unmatch --quiet -- .tutors-bin` first, so the next commit stops carrying it; its files stay in the folder. The Tauri side allows exactly that call.
- **Emptying the bin** (STU-0384, STU-0385). A new `FileOp`, `{ op: "delete", path }`, and `FileSystemPort.remove` now also takes a folder with nothing left in it. `planEmptyBin` walks the bin, never through a link (a new `link` flag on `DirEntry`, set by the node and Tauri adapters), and deletes every file and link, then each emptied folder, deepest first. The bin folder itself stays. The plan's note says it can't be put back; the Changes screen shows the plan with "Delete them for good" and "Keep them".
- **A delete can only empty the bin** (STU-0386). `checkPlan` refuses a delete outside `.tutors-bin/` (or of the bin itself) and a plan that mixes deletes with other changes, before anything runs. A delete plan has nothing to roll back and leaves no undo steps; Changes says emptying the bin can't be put back. `planFromJson` still reads only writes and moves, so an assistant's plan can never delete; the MCP plan view names a delete as `{ delete: path }`.

## Consequences

- ADR 0004's "plans never delete" now has one exception, limited to the bin and shown with its own warning.
- A course a lecturer made outside Studio keeps committing its bin until the first push from Studio adds the `.gitignore` line (Advanced mode asks; otherwise the setup plan before sending adds it).
- tutors-create's `gitignoreFile()` should gain `/.tutors-bin/` upstream, after which the adapter's addition becomes a no-op.
