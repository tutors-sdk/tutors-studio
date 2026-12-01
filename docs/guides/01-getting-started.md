# 1. Getting started

## Install Studio

Download the installer for your computer and open it. You don't need administrator rights. Step-by-step help, including what to click when your computer asks whether to open Studio, is in [Installing Tutors Studio](../install.md).

## The start screen

![The start screen, with Start a new course and Load a course](img/start.png)

When Studio opens you can:

- **Start a new course**: name it, pick how to start, and Studio makes the course folder for you.
- **Load a course**: point at a folder. If it's already a Tutors course, Studio opens it as it is. If it's a folder of your own slides, notes and labs, Studio makes a new course from it.
- **Your library**: the folders where you keep Tutors courses. Studio finds and checks every course in them ([Your library](14-library.md)).
- **Try it with a sample course**: shown the first time, before Studio lists any course of yours. Studio makes a course called Sample course, with the weeks and titles of Web Development II, in a folder you choose, and opens it. Try anything on it: your own courses are separate. Delete its folder when you're done.
- **Open the Studio guide**: a Tutors course about Studio, opened in Tutors on this computer the way students see a course. **Change a copy of the guide** makes a copy in a folder you choose and opens it in Studio, so you can change anything in it and see what Studio does: your own courses are separate.
- **Your courses**: the courses you opened lately, newest first, up to eight. Click one to open it.

**Back**, **Home** and **Your library** sit at the top of every screen. Back closes the screen you're on, the way its own Close or Back would: Settings, the library, Check and publish, a week, and finally the course. Home goes straight to the start screen. Alt+Left and Alt+Home do the same. The Tutors window has its own **Back** and **Home**, bottom left: one page back, and Tutors' home page.

Studio reopens the course you had open last. If that course's folder has been moved or deleted, Studio takes it off the list and tells you.

### Taking a course off the list

Press **Forget** beside a course to take it off **Your courses**. Its folder and files stay exactly where they are. Changed your mind? **Put it back** returns it to the same place in the list. To open a forgotten course again, use **Load a course** and choose its folder.

## Start a new course

![The New course questions](img/new-course.png)

1. **What is the course called, and who teaches it?** Type the course name. The lecturer's name is optional. Students see it.
2. **Start from a reference course, a template, or your own week?** Pick one of three:
   - **A reference course**: choose one from the **Reference course** list. Each is a real Tutors module (Web Development II, Android Programming in Kotlin, Agile Software Development, the Tutors reference course, Leaving Cert CS). Your course gets every week, section, lecture, lab and lab step it has, under the same titles, and Studio says how many weeks and items that is.
   - **Lecture and lab**: every week holds a lecture, a lab and a page of supporting resources. Pick 2, 4, 6, 8, 10 or 12 weeks. From six weeks, the weeks are grouped into sections and the last week is a review with a quiz.
   - **Shape my own week**: press **Continue** and answer **How does a teaching week break down?** Say how many teaching weeks the course runs, then how many lectures, labs and readings a typical week holds. Tick **Students build a project across the weeks** if they do, and Studio adds a project specification and starter code beside the weeks.
3. Press **Create course**. Studio makes a new folder named after the course in its home folder, the one the start screen and Settings show; the last question names it. The first time, with no home folder set, Studio asks for one and keeps it. To put one course somewhere else, press **Put it somewhere else…** before **Create course**.

Only the shape comes across from a reference course, never its pages, slides or PDFs. Every page starts with a line of starter text and shows **Not written yet**, so each week shows as still to write until you add your own material. Links to web pages keep their address. Videos aren't copied; add them with **Video link** ([Adding material](03-adding-material.md)). For a worked example, see [Build Web Development II in Studio](web-development-2-walkthrough.md).

A module handbook and an introduction sit beside the weeks of a template or your own week. You can add or remove anything later.

Studio won't make the course if:

- an answer is missing or out of range. It names each answer to change.
- a week would hold nothing, or more than five of one kind. It says what to change.
- a folder with the course's name is already there. Studio leaves that folder alone and says nothing was created.

A new course always passes Tutors' checks. There's no start date question. If you want a calendar, set **Teaching starts** later under Course details (see [Arranging a course](06-arranging.md#course-details)).

## Load a course you already have

Press **Load a course** and choose a folder.

- **A Tutors course** (it has a `course.md`) opens as it is. Studio writes nothing when it opens a course.
- **A folder of your own material** (slides, notes, lab sheets) becomes a new course. Studio asks for the course name, the lecturer (optional) and when teaching starts (optional, for the calendar). It then makes a week for each week number it finds in your file and folder names (`Week 3`, `wk03`, `03-...`) and puts each file it recognises into that week, each as its own lecture, reading, lab or link. You choose where the new course goes. **The folder you loaded is never changed.** Files it couldn't place stay in your folder so you can drop them on a week once the course is made.

If the folder holds nothing Studio can place in a week, it says what it looks for and makes nothing.

### A course from Moodle, Canvas or another learning platform

Export the course from your learning platform: a **Moodle course backup** (`.mbz`), or an **IMS Common Cartridge** (`.imscc`), which Canvas, Blackboard, Brightspace and Moodle all offer. Put the file in a folder and load that folder. Each section or module of the export becomes a week, in order, with its files, links and pages. What belongs to no week, such as Moodle's General section, is listed as left out: add it by hand once the course is made. Forums, quizzes and assignments have no file to carry over, so Studio leaves them out. If Studio can't read the export, it names the file, says why, and makes nothing.

## Next

[Finding your way around a course](02-course-map.md)
