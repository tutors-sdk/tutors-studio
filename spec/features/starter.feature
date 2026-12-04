Feature: Starting a course in the wizard
  As a lecturer making my first course
  I want a few plain steps, with my topics and their slides, lab sheets and links shown as the cards students will see
  So that I have a course students can open without learning how Tutors lays out folders

  Scenarios drive the new-course use case the wizard calls, with the wizard's answers, over a temporary folder
  on disk, then read the course back with course-rules as Tutors would (ADR 0079).

  @stu-0478 @ears-state
  Rule: While the lecturer is not in Advanced mode, the Studio shall open New course on the starter wizard, with a way to the other ways of starting a course.

    Scenario: A lecturer keeping it simple
      Then New course shall open on "starter" when Advanced mode is off
      And the wizard shall offer "More ways to start a course"

    Scenario: A power user
      Then New course shall open on "more" when Advanced mode is on
      And the other ways shall offer "Start a simple course instead"

  @stu-0479 @ears-event
  Rule: When the lecturer creates a course in the starter wizard, the Studio shall make each topic a folder at the top level of the course, titled as its card, with no weeks or units.

    Scenario: Three topics
      Given the lecturer's topics are "Welcome, Arrays, Final project"
      When the lecturer creates "Programming One" in the wizard
      Then the plan shall say "Create Programming One: 3 topics, with 3 sets of slides"
      And the course shall have the topic folders "topic-01-welcome, topic-02-arrays, topic-03-final-project"
      And "topic-02-arrays/topic.md" shall begin "# Arrays"
      And the course shall have no unit folders

  @stu-0480 @ears-event
  Rule: When the lecturer gives a card a picture in the starter wizard, the Studio shall copy the picture into that card's folder, so Tutors shows it on the card.

    Scenario: A topic, its slides and the course each with a picture
      Given the lecturer's topics are "Welcome"
      And the topic "Welcome" has the picture "Campus Photo.JPG"
      And the slides in "Welcome" have the picture "cover.png"
      And the course has the picture "logo.png"
      When the lecturer creates "Programming One" in the wizard
      Then the course shall hold the pictures "topic-01-welcome/campus-photo.jpg, topic-01-welcome/talk-01-slides/cover.png, logo.png"
      And "properties.yaml" shall have no icon

  @stu-0481 @ears-event
  Rule: When the lecturer gives a card an icon in the starter wizard, the Studio shall write the icon's Iconify name into that card's settings and leave no picture beside it.

    Scenario: A topic and the course with icons
      Given the lecturer's topics are "Welcome"
      And the topic "Welcome" has the icon "fluent-color:code-24"
      And the course has the icon "fluent-color:trophy-24"
      When the lecturer creates "Programming One" in the wizard
      Then the settings of "topic-01-welcome/topic.md" shall set the icon "fluent-color:code-24"
      And "properties.yaml" shall set the icon "fluent-color:trophy-24"
      And "topic-01-welcome" shall hold no picture

  @stu-0482 @ears-event
  Rule: When the lecturer adds slides with a PDF to a topic in the starter wizard, the Studio shall make a talk in that topic holding that one PDF.

    Scenario: Slides for the first lecture
      Given the lecturer's topics are "Welcome"
      And the slides in "Welcome" are titled "Course overview" with the PDF "Week 1 Overview.PDF"
      When the lecturer creates "Programming One" in the wizard
      Then the course shall hold "topic-01-welcome/talk-01-course-overview/week-1-overview.pdf"
      And "topic-01-welcome/talk-01-course-overview/course-overview.md" shall begin "# Course overview"
      And Tutors shall read "topic-01-welcome/talk-01-course-overview" as a "talk"

  @stu-0483 @ears-ubiquitous
  Rule: The Studio shall offer the starter wizard's icons as pictures that can be searched by word, drawn without a network.

    Scenario: Finding a book
      Then searching the icons for "book" shall find "fluent-color:book-24"
      And searching the icons for "zzz" shall find nothing
      And every icon shall be drawn from its own SVG, with no web address

  @stu-0484 @ears-event
  Rule: When the lecturer adds a lab sheet with a PDF to a topic in the starter wizard, the Studio shall make a tutorial in that topic holding that one PDF, which Tutors opens as the lab.

    Scenario: A lab sheet
      Given the lecturer's topics are "Arrays"
      And the topic "Arrays" has a lab sheet titled "Lab 1" with the PDF "lab1.pdf"
      When the lecturer creates "Programming One" in the wizard
      Then the course shall hold "topic-01-arrays/tutorial-01-lab-1/lab1.pdf"
      And Tutors shall read "topic-01-arrays/tutorial-01-lab-1" as a "tutorial"

  @stu-0485 @ears-event
  Rule: When the lecturer adds a link to a topic in the starter wizard, the Studio shall make a web link in that topic that opens the web address given.

    Scenario: A link to the documentation
      Given the lecturer's topics are "Arrays"
      And the topic "Arrays" has a link titled "MDN arrays" to "https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Array"
      When the lecturer creates "Programming One" in the wizard
      Then "topic-01-arrays/web-01-mdn-arrays/weburl" shall begin "https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Array"
      And Tutors shall read "topic-01-arrays/web-01-mdn-arrays" as a "web"

  @stu-0486 @ears-unwanted
  Rule: If the lecturer gives slides or a lab sheet a file that is not a PDF, or a card a file that is not a picture, then the Studio shall refuse the file and say what to choose instead.

    Scenario: PowerPoint as slides
      Then the slides "Lecture 1.pptx" shall be refused, saying "Lecture 1.pptx" then "isn't a PDF. Save it as a PDF (File, then Save as or Export) and add that."

    Scenario: A PDF as a picture
      Then the picture "notes.pdf" shall be refused, saying "notes.pdf" then "is not a picture a card can show. Choose a PNG, JPG, JPEG, GIF or SVG file."

  @stu-0487 @ears-unwanted
  Rule: If a topic or a card has no title, or a link has no web address, then the Studio shall name what to fill in instead of creating the course.

    Scenario: An untitled topic and a link with no address
      Given the lecturer's topics are "Welcome, "
      And the topic "Welcome" has a link titled "Reading" to ""
      When the lecturer creates "Programming One" in the wizard
      Then nothing shall have been created
      And the wizard shall say "Give topic 2 a title." and "Give the link in topic 1 a web address starting https:// or http://."

  @stu-0488 @ears-ubiquitous
  Rule: The Studio shall show every card in the starter wizard with its picture, its icon, or the usual icon for its kind, as Tutors shows it.

    Scenario: Three kinds of card
      Then a card with the picture "cover.png" shall show it as a PNG picture
      And a card with the icon "fluent-color:code-24" shall show that icon
      And a lab sheet with no picture or icon shall show "fluent-color:clipboard-task-24"

  @stu-0489 @ears-ubiquitous
  Rule: The Studio shall make a starter course that checks with no errors once each set of slides has its PDF.

    Scenario: A small course, complete
      Given the lecturer's topics are "Welcome, Arrays"
      And each topic's slides have a PDF
      And the topic "Arrays" has a lab sheet titled "Lab 1" with the PDF "lab1.pdf"
      And the topic "Arrays" has a link titled "MDN" to "https://developer.mozilla.org"
      When the lecturer creates "Programming One" in the wizard
      Then the course shall check with no errors

  @stu-0490 @ears-ubiquitous
  Rule: The Studio shall speak of topics, never weeks, in the starter wizard.

    Scenario: Every word on the wizard
      Then no word the wizard says shall mention a week

  @stu-0491 @ears-ubiquitous
  Rule: The Studio shall call a topic a topic, never a week, wherever it names one to the lecturer outside dates and calendars.

    Scenario: The course home, the add form, a card, the guide and the helper
      Then the word for a topic folder shall be "Topic"
      And a topic's card shall be called "topic"
      And the course home shall say "Everything checks out. 2 of 3 topics still to write."
      And the guide shall ask "What is topic 1 about?"
      And the helper shall say "Your topics are ready. Choose one and drop your slides onto it." when a course is made

  @stu-0522 @ears-event
  Rule: When the lecturer gives a card in a topic a line about it in the starter wizard, the Studio shall write the line under the card's title on its page, where Tutors shows it on the card.

    Scenario: Slides and a link, each with its line
      Given the lecturer's topics are "Welcome"
      And the slides in "Welcome" are titled "Lecture 1" with the line "A short tour of the course."
      And "Welcome" has a link "Tutors" to "https://tutors.dev" with the line "The Tutors home page."
      When the lecturer creates "Programming One" in the wizard
      Then "topic-01-welcome/talk-01-lecture-1/lecture-1.md" shall begin "# Lecture 1\n\nA short tour of the course."
      And "topic-01-welcome/web-01-tutors/tutors.md" shall begin "# Tutors\n\nThe Tutors home page."
      And each card in step 3 shall ask for "One line about it"
