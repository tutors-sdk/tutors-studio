Feature: Adding to a course in the lecturer's own words
  As a lecturer who thinks in lectures, labs and weeks
  I want to add them by those names
  So that I never learn that Tutors reads talk-, lab- and topic- folders

  Scenarios drive the AuthoringPort the app's "Add to this week" form uses, over a course held in
  memory. Nothing is written until the plan is accepted (STU-0001).

  @stu-0059 @ears-ubiquitous
  Rule: The Studio shall offer what a lecturer can add by the lecturer's own words, and map each word to the kind Tutors reads from a folder's name.

    Scenario Outline: The words a lecturer uses
      Given the words Studio offers
      Then "<word>" shall make a "<kind>"

      Examples:
        | word      | kind   |
        | Lecture   | talk   |
        | Practical | lab    |
        | Handout   | note   |
        | Website   | web    |
        | Repo      | github |
        | Module    | topic  |
        | YouTube   | panelvideo |
        | Section   | unit   |
        | Slides    | talk   |

  @stu-0060 @ears-event
  Rule: When a lecturer adds a lecture, lab, reading, link or code repository to a week by its plain name and a title, the Studio shall propose a plan that makes the folder Tutors reads and its first files.

    Scenario: A lab and a lecture added to Week 1
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Lab" called "CSS grid" to "topic-01"
      Then the plan shall make "topic-01/book-01-css-grid" with "00.CSS-grid.md"
      And nothing shall have been written to the course
      When the lecturer accepts the plan
      Then "topic-01/book-01-css-grid" shall show as a "Lab" titled "CSS grid"

    Scenario: A lecture added to Week 1
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "lecture" called "Flexbox" to "topic-01"
      Then the plan shall make "topic-01/talk-01-flexbox" with "slides.marp"
      When the lecturer accepts the plan
      Then the course shall have no errors

    Scenario: A link with its address
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Link" called "MDN on grid" at "https://developer.mozilla.org/en-US/docs/Web/CSS/grid" to "topic-01"
      Then the plan shall make "topic-01/web-01-mdn-on-grid" with "weburl"
      When the lecturer accepts the plan
      Then the course shall have no errors

  @stu-0061 @ears-event
  Rule: When a lecturer adds a week to the course or to a unit, the Studio shall propose a plan that makes the next numbered topic titled as the lecturer typed it.

    Scenario: Week 2 added to the course
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Week" called "Week 2: Layout" to the course
      Then the plan shall make "topic-02" with "topic.md"
      When the lecturer accepts the plan
      Then "topic-02" shall show as a "Topic" titled "Week 2: Layout"

  @stu-0062 @ears-unwanted
  Rule: If the lecturer's word, title, address or place can't make an item, then the Studio shall say what to change and propose no plan.

    Scenario: Answers Studio can't use
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Seminar" called "Ethics" to "topic-01"
      Then Studio shall say "doesn't know"
      When the lecturer then adds a "Lab" called "" to "topic-01"
      Then Studio shall also say "Give the lab a title"
      When the lecturer adds a "Link" called "Docs" at "docs.python.org" to "topic-01"
      Then Studio shall still say "starting with https://"
      When the lecturer adds a "Lab" called "Grid" to the course
      Then Studio shall say at last "A lab goes in a topic"
      And nothing shall have been written to the course

  @stu-0068 @ears-event
  Rule: When a lecturer makes a folder students can't see into a lecture, lab, reading or week by its plain name, the Studio shall propose a plan that renames the folder to the kind Tutors reads, keeps everything inside it, and adds only the files that kind still needs.

    Scenario: A folder of slides made into a lecture
      Given a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"
      When the lecturer makes "topic-01/Intro slides" a "Lecture"
      Then the plan shall move "topic-01/Intro slides" to "topic-01/talk-01-intro-slides"
      And the plan shall write "topic-01/Intro slides/talk.md"
      And the plan shall write nothing else
      And nothing shall have been written to the course
      When the lecturer accepts the plan
      Then "topic-01/talk-01-intro-slides" shall show as a "Talk" titled "Intro slides"
      And "topic-01/talk-01-intro-slides/intro.pdf" shall still be there

    Scenario: A loose folder made into a week
      Given a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"
      When the lecturer makes "Week 2" a "Week"
      Then the plan shall move "Week 2" to "topic-02"
      When the lecturer accepts the plan
      Then "topic-02" shall show as a "Topic" titled "Week 2"

  @stu-0069 @ears-event
  Rule: When a lecturer makes a folder of pages into a lab, the Studio shall propose numbering its unnumbered pages as steps, in name order, after any steps it already has.

    Scenario: A practical's pages become steps
      Given a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"
      When the lecturer makes "topic-01/Grid practical" a "Lab"
      Then the plan shall move "topic-01/Grid practical/setup.md" to "topic-01/Grid practical/01.setup.md"
      And the plan shall also move "topic-01/Grid practical/the grid.md" to "topic-01/Grid practical/02.the-grid.md"
      When the lecturer accepts the plan
      Then "topic-01/book-01-grid-practical" shall show as a "Lab" titled "Setup"
      And "topic-01/book-01-grid-practical" shall have no errors

  @stu-0070 @ears-unwanted
  Rule: If the lecturer's word can't make the folder something students see where it sits, then the Studio shall say which words can and propose no plan.

    Scenario: Words that don't fit the folder
      Given a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"
      When the lecturer makes "topic-01/Intro slides" a "Week"
      Then Studio shall say "a lecture, a lab or a reading"
      When the lecturer then makes "topic-01/Intro slides" a "Link"
      Then Studio shall also say "a lecture, a lab or a reading"
      When the lecturer finally makes "topic-01/lab-01" a "Lab"
      Then Studio shall still say "already see this as a lab"
      And nothing shall have been written to the course

  @stu-0071 @ears-state
  Rule: While a folder Tutors leaves out has a name that declares no kind, the Studio shall leave the lecturer to choose what it is, and offer no rename that picks the kind for them, alone or among the safe fixes.

    Scenario: Week 3 waits for the lecturer to say what it is
      Given a course whose topic-01 holds lab-01 and the lecturer's own folders "Intro slides" and "Grid practical"
      When the lecturer looks at what Studio would fix in "Week 3"
      Then Studio shall offer no rename for "Week 3"
      And the safe fixes shall leave "Week 3" where it is
      When the lecturer makes "Week 3" a "Week"
      Then the plan shall move "Week 3" to "topic-02"

  @stu-0122 @ears-ubiquitous
  Rule: The Studio shall offer a video link to add to a week and a section to add at the top of the course, by those names.

    Scenario: A video link added to Week 1
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Video link" called "Grid in five minutes" at "https://www.youtube.com/watch?v=dQw4w9WgXcQ" to "topic-01"
      Then the plan shall make "topic-01/panelvideo-01-grid-in-five-minutes" with "videoid"
      And the video's id shall be "dQw4w9WgXcQ"
      When the lecturer accepts the plan
      Then the course shall have no errors

    Scenario: A section added to the course
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Section" called "Front end" to the course
      Then the plan shall make "unit-01" with "unit.md"
      When the lecturer accepts the plan
      Then "unit-01" shall show as a "Unit" titled "Front end"

    Scenario: A section inside a week
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Section" called "Front end" to "topic-01"
      Then Studio shall say "A section goes at the top of the course"

  @stu-0135 @ears-event
  Rule: When a lecturer adds a lecture written as slides, the Studio shall propose a plan that starts it with a Marp deck whose first slide is the lecture's title and whose next slides, split by --- lines, are there to write over.

    Scenario: A lecture on flexbox, written as slides
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Lecture, written as slides" called "Flexbox" to "topic-01"
      Then the plan shall make "topic-01/talk-01-flexbox" with "slides.marp"
      And the deck shall start with Marp's settings
      And its first slide shall read "# Flexbox"
      And it shall have 5 slides
      When the lecturer accepts the plan
      Then the course shall have no errors

  @stu-0456 @ears-optional
  Rule: Where the Studio names a lab's folder, whether a new lab, a lab in a template or example, or a lab it copies into a course, the Studio shall start the name with book-, Tutors' own name for a lab's folder, so the reader opens the lab from its card.

    Scenario: Labs Studio names
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Lab" called "CSS grid" to "topic-01"
      Then the plan shall make "topic-01/book-01-css-grid" with "00.CSS-grid.md"
      And a template's week 2 lab shall be named "book-01-week-2-lab"
      And a copy of "lab-01-arrays" into a week holding "book-01" shall be named "book-02-arrays"

  @stu-0457 @ears-state
  Rule: While a course has a lab in a lab-… folder, the Studio shall offer on Check one plan that renames each such folder to book-…, keeping the rest of its name, and write nothing until the lecturer accepts it.

    @active
    Scenario: A course made before Studio named labs book-…
      Given a course with labs "topic-01/lab-01" and "topic-02/lab-01-arrays" beside "topic-02/book-01-loops"
      When the lecturer asks Studio to rename its labs
      Then the plan shall rename "topic-01/lab-01" to "topic-01/book-01"
      And the plan shall rename "topic-02/lab-01-arrays" to "topic-02/book-02-arrays"
      And nothing shall have changed yet
      When the lecturer accepts the renames
      Then "topic-02/book-02-arrays" shall show as a "Lab" titled "Arrays"
      And the course shall have no errors

    @inactive
    Scenario: A course whose labs are all book-…
      Given a course with labs "topic-01/book-01" and "topic-02/book-01-arrays" beside "topic-02/book-02-loops"
      When the lecturer asks Studio to rename its labs
      Then Studio shall offer no plan, saying "Every lab is already in a book-… folder, as Tutors names them."

  @stu-0458 @ears-state
  Rule: While a course with labs in lab-… folders is open, the Studio shall offer the same rename in Settings, listing each folder it renames before the lecturer accepts it.

    @active
    Scenario: Settings with such a course open
      Given how Settings is shown with a course open
      Then Settings shall be given the open course's lab rename plan and the way to accept it
      And the rename section shall list each folder it renames and its new name, then offer the rename

    @inactive
    Scenario: Settings with no course open
      Given how Settings is shown with a course open
      Then with no course open Settings shall be given no lab rename

  @stu-0527 @ears-event
  Rule: When a lecturer adds a group to a week by its plain name and a title, the Studio shall propose a plan that makes the next numbered unit folder in the week, with a unit.md titled as the lecturer typed it.

    Scenario: Two groups in Week 1, as tutors-starter's topics have
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Group" called "Unit One" to "topic-01"
      Then the plan shall make "topic-01/unit-01" with "unit.md"
      And nothing shall have been written to the course
      When the lecturer accepts the plan
      Then "topic-01/unit-01" shall show as a "Unit" titled "Unit One"
      When the lecturer then adds a "Group" called "Unit Two" to "topic-01"
      Then the plan shall make "topic-01/unit-02" next, with "unit.md"

  @stu-0528 @ears-event
  Rule: When a lecturer adds a side panel to a week by its plain name and a title, the Studio shall propose a plan that makes the next numbered side folder in the week, with a side.md titled as the lecturer typed it.

    Scenario: A side panel beside Week 1
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Side panel" called "Extras" to "topic-01"
      Then the plan shall make "topic-01/side-01" with "side.md"
      When the lecturer accepts the plan
      Then "topic-01/side-01" shall show as a "Side unit" titled "Extras"

  @stu-0552 @ears-optional
  Rule: Where a lecturer leaves a side panel's title empty, the Studio shall make the side panel with an empty side.md, so Tutors shows it with no heading, as tutors-starter's side unit.

    Scenario: The tutors-starter's untitled side unit
      Given a course whose topic-01 is titled "Week 1" and already holds lab-01
      When the lecturer adds a "Side panel" called "" to "topic-01"
      Then the plan shall make "topic-01/side-01" with "side.md"
      When the lecturer accepts the plan
      Then "topic-01/side-01/side.md" shall be empty
      And the course shall have no errors

  @stu-0529 @ears-state
  Rule: While a group or side panel sits in a week, the Studio shall offer to add lectures, labs, readings, links, code repositories and video links to it, as to the week, and make a folder in it that students can't see into one of those.

    Scenario: A lecture and a lab in a group, and a reading in a side panel
      Given a course whose Week 1 has a group "Unit One" and a side panel "Extras"
      When the lecturer adds a "Lecture" called "Lecture 1" to "topic-01/unit-01"
      Then the plan shall make "topic-01/unit-01/talk-01-lecture-1" with "talk.md"
      When the lecturer accepts the plan
      And the lecturer then adds a "Lab" called "Lab 1" to "topic-01/unit-01"
      Then the plan shall make "topic-01/unit-01/book-01-lab-1" next, with "00.Lab-1.md"
      When the lecturer accepts that plan too
      And the lecturer adds a "Reading" called "Handbook" to "topic-01/side-01" at last
      Then the plan shall make "topic-01/side-01/note-01-handbook" last, with "note.md"
      When the lecturer accepts the last plan
      Then the course shall have no errors
      And "topic-01/unit-01/talk-01-lecture-1" shall show as a "Talk" titled "Lecture 1"

    Scenario: A loose folder in a group made into a lab
      Given a course whose Week 1 has a group "Unit One" and a side panel "Extras"
      And the lecturer's own folder "topic-01/unit-01/Practical" in the group
      When the lecturer makes "topic-01/unit-01/Practical" a "Lab"
      Then the plan shall move "topic-01/unit-01/Practical" to "topic-01/unit-01/book-01-practical"

    Scenario: The add form in a group offers what a week holds, but no group inside it
      Given how a group's add form chooses its words
      Then a group in a week shall add with the group scope
      And the group scope shall offer the week's words but not "Group" or "Side panel"

  @stu-0530 @ears-unwanted
  Rule: If the lecturer adds a group or side panel inside a group, a side panel or anywhere but a week, then the Studio shall say it goes straight in a topic and propose no plan.

    Scenario: Groups only go straight in a week
      Given a course whose Week 1 has a group "Unit One" and a side panel "Extras"
      When the lecturer adds a "Group" called "Inner" to "topic-01/unit-01"
      Then Studio shall say "A group goes straight in a topic"
      When the lecturer then adds a "Side panel" called "Inner" to "topic-01/side-01"
      Then Studio shall also say "A side panel goes straight in a topic"
      When the lecturer adds a "Group" called "Top" to the course
      Then Studio shall say at last "A group goes straight in a topic"
      And nothing shall have been written to the course

  @stu-0545 @ears-event
  Rule: When a lecturer drops material on a group or side panel in a topic, the Studio shall show a plan that puts each item it makes in that group or side panel, as it does for a topic.

    Scenario: A zip and slides dropped on a group
      Given a course whose Week 1 has a group "Unit One" and a side panel "Extras"
      When the lecturer drops "Resource 1.zip" and "intro.pdf" on "topic-01/unit-01"
      Then the plan shall put "topic-01/unit-01/archive-01/Resource-1.zip" in the group
      And the plan shall put "topic-01/unit-01/talk-01/intro.pdf" in the group too
      When the lecturer accepts the dropped material
      Then the course shall have no errors
      And "topic-01/unit-01/archive-01" shall show as a "Archive" titled "Resource 1"
