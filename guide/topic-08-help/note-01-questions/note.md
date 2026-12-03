---
icon:
  type: fluent-emoji:red-question-mark
---

# Questions and problems

What to do when something doesn't work.

[[toc]]

## Installing and opening

**My computer won't open Studio, or says it can't check it.** Studio's installers aren't signed yet, so your computer asks once. The lab **Your first course**, step **Install Studio**, shows what to press.

**Studio opened the start screen, not my course.** Its folder was moved, renamed or deleted, so Studio took it off **Your courses** and said so. Use **Load a course** and choose the folder where it is now.

## The course

**A topic or item says "Won't be published".** Its folder's name doesn't tell Tutors what it is. Open it and use **Let students see this**.

**A topic says "Still to write" but I've written it.** At least one page in it still has Studio's starter text. Open the topic and look for **Not written yet** under its pages.

**I changed files in another app and Studio shows the change.** That's expected: Studio watches the course folder.

## Adding files

**Some dropped files went to "Left in the tray".** Nothing in their name says which week they're for, or the course has no topic for that week yet. Use **Choose a topic** beside each.

**A file I dropped is flagged as something students won't see.** Tutors doesn't publish that kind (an Excel or Keynote file, say). Studio kept it in the topic's working files. Export it to PDF, or zip it, and drop that.

**My lab shows a PDF instead of its steps.** A PDF sits at the top of the lab. In Advanced mode, move it into the lab's `archives` folder and link it from a step, or attach it to a step with **Attach a file**.

## Saving and publishing

**Publish says to sort out problems first.** The course has errors. Open **Check and publish**, try **Fix all safe**, then deal with what's left.

**Where is Publish online?** Publishing through Netlify is coming soon. Until then, **Save the course** keeps it checked and ready for Tutors on this computer.

**The Tutors window doesn't show my latest change.** Look at the foot of the contents. **updating…** means Studio is still rebuilding. **the last change didn't build** means the window kept the last good build: **Check and publish** shows what's wrong.

**Studio says it is missing its Tutors tools.** Download Studio again and install it over this copy. Your courses and settings stay as they are.

## AI agents

**Claude says it can't read this course.** You decide course by course: tick **Let Claude read this course's problems…** on **Check and publish**, in Advanced mode.

**"A model on this computer" can't find Ollama.** Install it from [ollama.com/download](https://ollama.com/download), open it, then press **Check again** in Settings.

**My agent's changes didn't happen.** While Studio has the course open, they wait on **Check and publish** for you to **Accept**.

## Undo

**Put back says a file has changed since.** You, or another app, changed a file that change wrote, so Studio left it rather than lose your later work.

**Where did a removed item go?** Into the course's bin, the `.tutors-bin` folder in the course folder. Use **Put back** under **Changes**.

## Still stuck?

[Open an issue](https://github.com/tutors-sdk/tutors-studio/issues/new) saying which computer you have, what you pressed and what you saw. A screenshot helps most.
