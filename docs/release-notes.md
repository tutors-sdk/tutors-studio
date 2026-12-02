## Install Tutors Studio {{version}}

Download the one file for your computer and open it. No administrator rights or other software needed.

| Your computer                | Download                          |
| ---------------------------- | --------------------------------- |
| Mac (Intel or Apple silicon) | `Tutors-Studio-macOS.dmg`         |
| Windows 10 or 11             | `Tutors-Studio-Windows-setup.exe` |
| Ubuntu, Debian or Mint       | `Tutors-Studio-Linux.deb`         |
| Any other Linux              | `Tutors-Studio-Linux.AppImage`    |

{{signing}}

Step-by-step help, with what to click on each computer: [Installing Tutors Studio](https://github.com/tutors-sdk/tutors-studio/blob/main/docs/install.md).

IT departments: `Tutors-Studio-Windows.msi` installs for every user of a machine; `SHA256SUMS.txt` checks the downloads.

Every file here was installed and opened on a clean macOS, Windows, Ubuntu 22.04 and Ubuntu 24.04 machine before this release was made.

## Studio 1.0.1

**A model on this computer works again once Studio is installed.** In 1.0.0, Studio installed on Windows couldn't find Ollama or any of its models, and said Ollama wasn't running even when it was. Ollama turned Studio away because of the address Studio's window has once installed. Studio 1.0.1 asks Ollama in a way it answers on Windows, macOS and Linux, with nothing to set up in Ollama. Choose **A model on this computer** in **Settings** to see your models.

Everything else is as in 1.0, described below.

## Studio 1.0

Tutors Studio is a desktop app for lecturers who build courses for [Tutors](https://tutors.dev). It shows your course folder the way Tutors will publish it, tells you in plain words what students won't see and why, and fixes it for you. You don't need to know Git, markdown or how Tutors reads folders.

This is Studio's first release. Everything below is in it.

Three promises hold everywhere in Studio:

- **Studio shows your course the way Tutors will publish it.** It runs the same rules as Tutors itself, so when Studio says students won't see something, they won't.
- **Nothing changes until you say so.** Every change is shown first under **Before anything changes**, and nothing is written until you press the button there. Dropping files on a week is the one exception: it goes straight in, with **Put it back**.
- **Everything can be put back.** **Changes** lists every change Studio made, and any of them can be undone. Anything removed goes to the course's bin, never deleted.

### Tutors comes inside Studio

- Studio carries **Tutors 17.1.0**: the Tutors reader and the Tutors tools are inside the installer. You don't need Deno, Node, Docker or a terminal to see or check your course.
- **View Tutors locally** opens your course in Tutors on your own computer, in your browser (or in a Studio window, if you choose that in Settings). It updates as you work, and says when Tutors is rebuilding and how long it took.
- The Studio guide and your library are listed on the home page of the Tutors inside Studio.

### Starting a course

- **A welcome on first install** asks how you like to work, whether you want AI help at all, how Studio should look, and where your courses live. Every choice can be changed later in Settings.
- **New course** starts from a reference course (Web Development II, Android Programming in Kotlin, Agile Software Development, the Tutors Reference Course, or Leaving Cert CS) with its weeks and titles, from the **Lecture and lab** template, or from a week you shape yourself: how many weeks, and how many lectures and labs in each.
- **Guide me, week by week** walks you through a new course one week at a time, and shows how far each week has come.
- New courses go straight into your Studio home folder; there is no folder chooser to get lost in.
- **Load a course** opens any folder: a Tutors course you already have, a folder of your own material made into a new course (your folder is never changed), a **Moodle backup** (`.mbz`) or an **IMS Common Cartridge** (`.imscc`) from Canvas, Blackboard, Brightspace or Moodle.
- The start screen lists recent courses, reopens the last one, and lets you take a course off the list (with **Put it back**).

### Finding your way around

- **The course home** shows every week with its state, and marks weeks changed since you last published.
- Plain labels say what each folder is to students. **Won't be published** says why in a sentence, and offers the fix.
- **Back** and **Home** work on every screen.

### Adding material

- **Add to this week** and **Add a week** in your own words: a lecture, a lab, a reading, a video link, a section. Studio names the folders the way Tutors needs.
- **Drop files** on a week and they go straight in. Drop a whole folder on the course and the tray shows where everything will go before anything moves.
- Each item has an upload button that names what it takes: one PDF for a lecture, a markdown file for lab steps, attachments for a reading, a zip for an archive.
- **Every added file is a copy.** Studio never moves, changes or removes your original, and never writes through a link.
- **My files** shows your own folder beside the course, read only, to add from.
- Studio puts every PDF, slide deck, handout and download where Tutors shows it, and lets you attach files to notes and lab steps.

### Writing

- **Write a page** in plain language, with no markdown to learn. Insert tables, maths, diagrams and code blocks.
- **Lectures written as slides**, with previews of slides (Marp) and diagrams (Mermaid).
- **The lab builder**: add, order, rename and remove steps, with pictures, and write a lab's setup page plainly.
- **The quiz designer** makes a quiz without writing its markdown, and checks it.
- **A week's card** is edited as the card students see: its title and summary. Writing students never see moves into a note.
- **Course details** and **card pictures**, each through a plan you accept.
- The markdown editor is there in Advanced mode.

### Arranging and undoing

- Drag weeks and items to reorder them, drop above or below, move, rename, hide or remove anything: folders, pages, files and card pictures.
- Removed things go to **the bin**, which is kept out of Git; **Empty the bin** clears it when you're sure.
- **Changes** lists everything Studio changed since you opened the course, and puts any of it back.

### Check and publish

- **Check** lists what students won't see, errors first, in a lecturer's words. **Fix all safe** fixes everything that can't go wrong in one plan.
- **Save the course** checks it and adds the setup Tutors expects, in the course's own folder.
- The Tutors command line runs as the last check before anything is saved, so a course Studio saves is one Tutors accepts.
- **Hand off to GitHub** (Advanced mode) commits and pushes with your computer's own Git and sign-in.
- **Save as a website** (Advanced mode) builds the course into a folder you can host anywhere.
- **What changed since the last publish** shows exactly what students will see differently.

### Your library

- Name the folders where you keep courses, and Studio finds and checks every Tutors course in them, showing which are ready to use and which need fixing. Searching shows its progress and never holds up Studio.
- **Add from your library** on any week, or **Add picks to** any course: weeks, units and items are copied in, and links to other courses are followed.
- **Make a new course from your library**, picking the sound parts of several courses.
- **Share with colleagues** into a shared folder or a Google Drive folder, under a licence you choose.

### Running the term

- **This term** shows the week of the term, keeps weeks back until a day you choose, and says when a week is due.
- **Start next year from this one** makes next year's course from this year's, with the calendar moved to your first day of teaching.
- **Learning outcomes**: write what students can do, tag each item with the outcomes it serves, and see the map of where each one is served.

### The helper and AI assistants

- AI is **optional**. Turn it off in the welcome or in Settings and the helper is gone entirely.
- Choose **Claude** (with your own key, kept in your computer's keychain) or a model on your own computer through **Ollama**. Claude only reads a course you allow it to, course by course.
- The assistant **sees the screen you're on** and writes its answer into the page you have open, as a change you can undo.
- **A queue of work**: ask for several things, and each task remembers where you asked it, runs one at a time, and waits in its own side panel for you to look.
- Assistants **propose**, they never just change things: a lab from your notes, titles, an order. Each arrives as a plan you accept or not.
- An MCP server lets an AI agent on your computer work on a course through the same plans.

### Settings and accessibility

- Light and dark, **dyslexia mode** (a cream palette and OpenDyslexic or Verdana, following the BDA style guide), text size from 100% to 200%, high contrast and reduced motion.
- **Advanced mode** shows folder names, the markdown editor and the Git hand-off for those who want them.
- **Usage counts** are opt-in and stay on your computer.
- **Updates** shows which Studio and which Tutors you have. Studio checks for a newer version when it opens, at most once a day, and never installs one unless you press **Update now**.

### The Studio guide

- **Open the Studio guide** on the start screen opens Studio's own help as a Tutors course, with screenshots, a path for everyone and one for advanced users. It's also on the [Studio website](https://tutors-sdk.github.io/tutors-studio/guide/index.html).

### Studio from a terminal

- **Add the command line to this computer** (Advanced mode) adds a `tutors-studio` command that runs every journey without a window: new, load, check, fix, save, publish, library, compose, share and borrow, for scripts and CI.

## Not in 1.0 yet

- **Publish online to Netlify** is coming soon. For now, **Save the course** and hand it off through GitHub, or save it as a website.
- The installers are not yet signed by Apple or Microsoft, so each computer asks you to confirm once. [Installing Tutors Studio](https://github.com/tutors-sdk/tutors-studio/blob/main/docs/install.md) shows what to click.
- Until updates are signed, **Settings, Updates** opens the download page instead of installing a newer Studio for you.

## Help

- [The Studio guides](https://github.com/tutors-sdk/tutors-studio/tree/main/docs/guides), one job each, in the words you see on screen.
- [Questions and problems](https://github.com/tutors-sdk/tutors-studio/blob/main/docs/guides/troubleshooting.md).
- Report a problem on [GitHub issues](https://github.com/tutors-sdk/tutors-studio/issues).
