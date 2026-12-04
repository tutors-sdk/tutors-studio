---
icon:
  type: fluent-emoji:wrench
---

# Advanced mode

What it adds, and how to turn it on and off.

[[toc]]

> 🎬 **Video to come: A tour of Advanced mode** (about 3 minutes).

<!-- VIDEO: advanced-mode -->

## Turn it on

Open **Settings** from the start screen or the foot of the contents.

![Settings: Appearance, Reading and Vision at the top](img/settings.png)

Scroll to **Advanced** and tick **Advanced mode**. Studio says what it's for, and while it's on the foot of every screen says **Advanced mode is on**, with **Turn it off in Settings**.

![Settings with Advanced mode on: Add the command line to this computer, and Tutors on this computer](img/settings-advanced.png)

Turn it off and Studio goes back to the basics. Nothing you made changes.

## What it adds

- **File and folder names** on every screen, under each title in the contents, and "Course folder" in place of "The whole course".
- **Edit the markdown** on every page.
- The rules version, and the technical words for findings and plans, with every rename listed in full.
- On **Check and publish**: **Hand off to GitHub**, **Save as a website…**, and the switches for AI agents.
- **Add the command line to this computer**: a `tutors-studio` command for any terminal.
- **Tutors on this computer**: which Tutors shows your courses, including your own copy.
- **Who can see this course** on the course home: students sign in with GitHub, the course kept out of the Tutors catalogue, and the educators and students let in.

![Check and publish in Advanced mode: An assistant on this computer, and Hand off to GitHub](img/check-advanced.png)

## The markdown editor

**Edit the markdown** opens a page's markdown beside a preview:

![Edit page: course.md on the left, its preview on the right](img/markdown-editor.png)

The preview never runs raw HTML from a page. **Save** offers a plan that writes only that page. If the page changed on disk since you opened it (in another editor, say), Studio offers no plan and tells you, so nothing is overwritten.

## Hand off to GitHub

If the course folder is a Git repository, **Hand off to GitHub** shows the branch, where it pushes to, and how many files changed since the last commit. Type a message such as `Week 3 slides` and press **Commit and push**. Studio uses your computer's own Git and its sign-in.

Studio only ever runs `git status`, `add`, `commit` and `push`. It never pulls, merges, rebases or force-pushes, and it commits nothing while the course has errors, or while the course's `.gitignore` doesn't leave out the generated `json/` folder (**Leave json/ out of git** adds it).

## Who can see this course

On the course home, **Who can see this course** decides who reads the course once it is online. Tick **Students sign in with GitHub to see it**, then list the **Educators** and **Students** by their GitHub usernames, one a line. After a student's username, a comma and their name tells Tutors what to call them, such as `octocat, Mona Lisa`. Leave **Students** empty to let in anyone who signs in. **Keep it out of the Tutors catalogue** stops the course being listed for everyone to find.

**Save who can see it** shows the plan: it sets `auth` and `private` in `properties.yaml` and writes the lists into `enrollment.yaml`. Tutors only checks the lists when students sign in, so Studio won't save a list without sign-in. Emptying both lists moves `enrollment.yaml` to the bin.

## Save as a website

**Save as a website…** builds the course with tutors-lite into a folder of plain web pages that opens in any browser without the internet, saved as `<course>-website`. Copy the folder to any web host. This guide is published that way on GitHub Pages.
