---
icon:
  type: fluent-emoji:light-bulb
---

# How Studio works

Three promises, and the helper.

![This guide open in Studio, which shows it as a course like any other](img/guide-in-studio.png)

Press **Open the Studio guide** on the start screen and this course opens in Tutors on this computer, the way students will see a course, and Tutors' home page lists it from then on. Press **Change a copy of the guide** and Studio makes a copy in a folder you choose, the first time, and opens it in Studio. It is an ordinary Tutors course: change anything in it to see what Studio does, and your own courses are untouched.

[[toc]]

## 1. Studio shows the course the way Tutors will publish it

Studio runs the same rules as Tutors itself, from the `@tutors/course-rules` package. When Studio says students won't see something, they won't, and the sentence it shows is the same one `tutors validate` prints.

## 2. Nothing changes until you say so

Every change first appears under **Before anything changes**, with a plain summary such as: Studio will make “Week 3” a topic students see. Everything in it stays. Nothing is written until you press the button there. The one exception is dropping files on a topic, which goes straight in and gives you **Put it back**.

```mermaid
flowchart LR
    A[You ask for a change] --> B[Studio makes a plan]
    B --> C{Before anything changes}
    C -->|You accept| D[Studio applies the whole plan]
    C -->|Cancel| E[Nothing is touched]
    D --> F[Changes lists it, with Put back]
```

A plan is applied whole or not at all. If a file is open in another app part-way through, Studio undoes what that plan did and names the file.

## 3. Everything can be put back

**Changes** lists every change Studio made since you opened the course. Anything removed goes to the course's bin, a hidden `.tutors-bin` folder, and is never deleted.

## The helper

![The helper speaking up on a course with one thing to fix](img/helper.png)

The paper note in the corner is the helper. It speaks up at a few moments: when a course with problems opens (with **Show me**), when a new course is ready, when everything checks out (with **Publish**), and when you open an empty topic. It never speaks while you're typing or dragging, and **Not now** puts it away. Click it to ask a question. With no AI agent chosen, it answers from Studio's own guide.

**Hide helper** puts it away until you bring it back under **Settings → Helper**.
