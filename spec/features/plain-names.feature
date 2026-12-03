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
