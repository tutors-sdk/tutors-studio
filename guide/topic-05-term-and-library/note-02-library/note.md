---
icon:
  type: fluent-emoji:books
---

# Your library

The folders where you keep courses, checked, and new courses made from them.

[[toc]]

> 🎬 **Video to come: Your library** (about 3 minutes).

<!-- VIDEO: library -->

![Your library: a folder called Teaching, with one course ready to use and one that needs fixing](img/library.png)

## Add a folder

1. Press **Your library**, at the top of every screen beside **Back** and **Home**.
2. Press **Add a folder** and choose one: your Documents, a shared drive, a folder of a colleague's modules. Studio looks in it and every folder inside it, up to six levels down, and checks each course it finds.
3. **Take out** removes a folder from your library. Its files stay where they are.

Studio counts a folder as a course when it holds a `course.md`. It never changes a course in your library.

Studio remembers what it found, so the library shows at once next time, with when Studio last looked. Press **Look again** after changing a course in a library folder outside Studio.

## Ready to use, or needs fixing

- **Ready to use**: Tutors would publish it as it is. Studio shows how many weeks, lectures and labs it has.
- **Needs fixing**: something would stop Tutors publishing it. Press **Open**, then **Check and publish**, to see each problem.

**Show your library in Tutors** builds each course that's ready and lists them on Tutors' home page, marked "In your library".

## Add to a course you have

Open your course, then press **Your library** at the top of the screen.

1. Press **Pick from it** on a ready course, and **Pick** any unit, week, lecture or lab.
2. Under **Add to** your course, choose where each pick **Goes in**: a unit goes in at the end; a week goes in at the end, as the next week of one of your units, or into one of your weeks; a lecture or lab goes in one of your weeks, or the module's own unit.
3. Press **See the plan**, then **Make this change**.

Each copy takes the next free number of its kind, so nothing already in your course is replaced. The change is in **Changes**, so you can put it back.

## Make a new course from your library

From the start screen, with no course open:

1. Press **Pick from it** on a course and **Pick** any week, lecture or lab.
2. Under **Your new course**, name the course and choose where each pick goes.
3. Press **See the plan**, then **Create course**.

Everything is a copy. A page called **Borrowed material** in the new course lists what came from where.

## Share with colleagues

A **registry** is a shared folder of courses and items, on a shared drive or in Google Drive. Press **Share** on a ready course, choose **The whole course** or one item, pick the registry folder, give a **Publisher** and a **Licence** (such as CC-BY-4.0), and press **See the plan**, then **Share**. Studio shares nothing without a licence, and never the term's dates, the student list or hidden files.

```mermaid
flowchart LR
    A[Your library folders] --> B{Checked by Tutors' rules}
    B -->|Ready to use| C[Pick from it]
    B -->|Ready to use| D[Share into a registry]
    B -->|Needs fixing| E[Open and fix]
    C --> F[A new course, every pick a copy]
    D --> G[Colleagues add the registry to their library]
```
