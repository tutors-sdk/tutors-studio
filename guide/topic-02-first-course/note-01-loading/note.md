---
icon:
  type: fluent-emoji:open-file-folder
---

# Loading a course you already have

A Tutors course opens as it is. A folder of slides and notes becomes a new course. So does a Moodle or Canvas export.

> 🎬 **Video to come: Loading your own material** (about 3 minutes).

<!-- VIDEO: loading -->

Press **Load a course** on the start screen and choose a folder.

## A Tutors course

A folder with a `course.md` in it opens as it is. Studio writes nothing when it opens a course. If something in it won't be published, the course map says so and the helper offers **Show me**.

## A folder of your own material

Anything else is read as your material: slides, notes and lab sheets. Studio asks for:

1. the course name;
2. the lecturer (optional);
3. when teaching starts (optional, for the calendar).

It then makes a topic for each week number it finds in your file and folder names, and puts each file into that topic as its own lecture, reading, lab or link:

| Your file or folder is called | Studio reads the week as |
| ----------------------------- | ------------------------ |
| `Week 3`                      | 3                        |
| `wk03`                        | 3                        |
| `03-forms.pdf`                | 3                        |
| `marks.xlsx`                  | none: it stays behind    |

The new course goes in Studio's home folder, in a folder named after it. **The folder you loaded is never changed.** Files Studio couldn't place stay in your folder, so you can drop them on a week once the course is made.

Want to try it? **The term and your library** has **Sample material to load**, a zip of a small folder of material: unzip it and load the folder.

## A course from Moodle, Canvas or another platform

Export the course from your learning platform as a **Moodle course backup** (`.mbz`) or an **IMS Common Cartridge** (`.imscc`), which Canvas, Blackboard, Brightspace and Moodle all offer. Put the file in a folder and load that folder.

```mermaid
flowchart LR
    M[Moodle backup .mbz] --> L[Load a course]
    C[Common Cartridge .imscc] --> L
    F[Folder of slides and notes] --> L
    L --> P{Before anything changes}
    P --> N[A new Tutors course, one topic per section]
```

Each section of the export becomes a topic, in order, with its files, links and pages. Forums, quizzes and assignments have no file to carry over, so Studio leaves them out and lists them.
