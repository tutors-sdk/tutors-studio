Feature: Adding a card from Tutors to a topic
  As a lecturer working on a topic of my course
  I want to find courses, topics, talks, labs and lab steps other lecturers publish on Tutors, and copy them into my topics
  So that my course has its own copy of good material that already exists, which I can change

  Scenarios drive the headless `cards` command over a course folder on disk and a cards file in the harness's
  tutors-card-catalogue/1 shape, with each course's content in the tutors-card-content/1 shape and the files its
  made-up site serves, through the same use cases the topic's Add a card from Tutors and Your library's picked cards
  call (ADR 0080, ADR 0081). The panels themselves are driven in tests/ui/tutors-cards.test.ts.

  Background:
    Given the Tutors cards harvested from the catalogue
    And a course of my own, "Mobile", with 2 weeks

  @stu-0500 @ears-state
  Rule: While a topic of an open course is shown, the Studio shall offer Add a card from Tutors on the topic, which searches the course and topic cards harvested from the Tutors catalogue by name.

    Scenario: A topic's page offers the Tutors cards
      Given the page of a topic of an open course
      Then it shall offer "Add a card from Tutors" on a topic that students will see

    Scenario: The cards are counted
      When the lecturer asks for the Tutors cards
      Then the command shall print "2 courses, 3 topics, 2 talks, labs and notes, and 2 lab steps, harvested 2026-12-01 from catalogue.tutors.dev."

  @stu-0501 @ears-event
  Rule: When the lecturer types words into the Tutors card search, the Studio shall list the course and topic cards whose title or course has a word starting with each word typed, titles that start with the words first, at most 25.

    Scenario: A topic found by the start of its words
      When the lecturer searches the Tutors cards for "java"
      Then the first card shall be "Topic: JavaScript basics, from Full Stack Web Development"
      And the command shall print "1 card."

    Scenario: A course's own card comes before its topics
      When the lecturer searches the Tutors cards for "full stack"
      Then the first card shall be "Course: Full Stack Web Development"
      And the command shall print "3 cards."

    Scenario: Nothing called that
      When the lecturer searches the Tutors cards for "zebra"
      Then the command shall say no Tutors card is called "zebra"

    Scenario: Each card found names its page on Tutors
      When the lecturer searches the Tutors cards for "sql"
      Then the command shall print "Topic: SQL queries, from Introduction to Databases (https://tutors.dev/topic/intro-databases/topic-01)"

  @stu-0504 @ears-unwanted
  Rule: If the Studio can't read the Tutors cards, then the Studio shall say so where the cards are searched, add nothing, and read them again when the lecturer tries again.

    Scenario: Offline, then online
      Given the Tutors cards can't be reached
      When the lecturer asks for the Tutors cards
      Then the command shall print "Studio couldn't reach the Tutors cards. Check this computer is online, then try again."
      And the cards shall be read once the lecturer tries again online

  @stu-0505 @ears-unwanted
  Rule: If the Tutors cards file is not a card catalogue, then the Studio shall say it can't read it and show no cards.

    Scenario: Some other JSON
      Given a cards file that is some other JSON
      When the lecturer asks for the Tutors cards
      Then the command shall print "The Tutors cards file isn't a card catalogue (tutors-card-catalogue/1)."

  @stu-0506 @ears-state
  Rule: While Your library is shown, the Studio shall show the Tutors cards as a registry of its own, each card with its picture or initials, title, summary and course, the most visited courses first, searchable by name.

    Scenario: Your library shows the Tutors cards
      Given Your library
      Then it shall show the "Tutors cards" beside the lecturer's library folders
      And the first card shall be the most visited course, "Full Stack Web Development"

  @stu-0508 @ears-ubiquitous
  Rule: The Studio shall carry the Tutors cards harvested from the Tutors catalogue inside itself, so a lecturer searches and adds them with no network.

    Scenario: The cards inside Studio
      When the lecturer asks for the Tutors cards Studio carries
      Then they shall be a card catalogue of more than 300 courses
      And the window, the browser preview and the command line shall all read them from inside Studio

    Scenario: A newer harvest carried inside Studio
      Given a newer harvest of 2 courses, with their content beside it
      When it is carried inside Studio
      Then Studio shall carry 2 course cards and the writing of both courses
      And a file that isn't a card catalogue shall be refused, leaving the cards Studio carries as they were

  @stu-0509 @ears-event
  Rule: When the release harness has harvested Tutors cards that differ from the ones the Studio carries, the Studio's cards bot shall open a pull request that carries the new harvest inside the Studio.

    Scenario: The cards bot after each weekly harvest
      Given the cards bot
      Then it shall run on Mondays after the harness's harvest
      And it shall carry the harness's latest harvest and its content inside Studio and open a pull request when either changed

  @stu-0510 @ears-event
  Rule: When the lecturer chooses a card size in the Tutors cards, the Studio shall show only cards of that size: whole courses, topics, the talks, labs and notes in a topic, or single lab steps.

    Scenario: Cards come in four sizes
      Given the Tutors cards on a topic's page and in Your library
      Then each shall offer a card size of "Courses", "Topics", "Talks, labs and notes" or "Lab steps"

    Scenario: Only lab steps
      When the lecturer searches the "step" Tutors cards for "joins"
      Then the first card shall be "Lab step: Inner joins, from Joins in practice in Introduction to Databases"
      And the command shall print "2 cards."

    Scenario: Only topics
      When the lecturer searches the "topic" Tutors cards for "sql"
      Then the first card shall be "Topic: SQL queries, from Introduction to Databases"
      And the command shall print "1 card."

  @stu-0511 @ears-ubiquitous
  Rule: The Studio shall offer as Tutors cards each talk, lab, note and other part of a topic that has a page of its own on Tutors, and each step of a lab, each named with the topic or lab and the course it comes from.

    Scenario: A lab found before its steps
      When the lecturer searches the Tutors cards for "joins"
      Then the first card shall be "Lab: Joins in practice, from SQL queries in Introduction to Databases"
      And the command shall print "Lab step: Inner joins, from Joins in practice in Introduction to Databases (https://tutors.dev/lab/intro-databases/topic-01/joins-lab/01)"

    Scenario: A talk found by its name
      When the lecturer searches the Tutors cards for "relational"
      Then the first card shall be "Talk: Relational design, from SQL queries in Introduction to Databases"

  @stu-0513 @ears-state
  Rule: While Your library is shown with a course open, the Studio shall show on the left the Tutors cards picked for that course under the topic each is going to, each with a choice of the course's topics and Remove.

    Scenario: The picked cards on the left
      Given Your library with "Mobile" open
      Then the cards picked for it shall be shown on the left, beside the library
      And each picked card can go into "Week 1" or "Week 2"

  @stu-0514 @ears-event
  Rule: When the lecturer presses Pick on a Tutors card in Your library with a course open, the Studio shall put it in the picked cards under the course's first topic, take it out again when they press it a second time, and write nothing to the course.

    Scenario: Picked, then picked again
      Given Your library with "Mobile" open
      When the lecturer picks the Tutors card for "sql"
      Then it shall be going to "Week 1"
      And picking it again shall take it out, with nothing written to "Mobile"

  @stu-0515 @ears-event
  Rule: When the lecturer presses Add on the picked cards, the Studio shall copy each picked card into the topic it is going to, in the course's order, save it at once, and say how many cards went into each topic.

    Scenario: Two picks added together
      When the lecturer adds the picked Tutors cards "relational" to "unit-1/topic-02" and "inner joins" to "unit-1/topic-01" of "Mobile"
      Then the command shall print "Added 2 cards to mobile: 1 in unit-1/topic-01 and 1 in unit-1/topic-02."
      And "Mobile" shall hold "unit-1/topic-02/talk-02/talk.md" starting "# Relational design"

  @stu-0516 @ears-event
  Rule: When the lecturer adds a topic, talk, lab, note or lab step card to a topic, the Studio shall copy that card's writing and files into the topic as the course's own: a topic's talks, labs and notes join the topic, a talk, lab or note goes in under the next free number of its kind, a lab step as a lab of its own, and Borrowed material says where it came from.

    Scenario: A topic card's talks and labs join the topic
      When the lecturer adds the first Tutors card for "sql" to "unit-1/topic-02" of "Mobile"
      Then the command shall print "Copied SQL queries into unit-1/topic-02."
      And "Mobile" shall hold "unit-1/topic-02/talk-02/talk.md" starting "# Relational design"
      And its file "unit-1/topic-02/talk-02/relational.pdf" shall be the one its course's site serves, "pdf:relational"
      And Borrowed material shall say it came from "Introduction to Databases" on Tutors

    Scenario: A lab step becomes a lab of its own
      When the lecturer adds the first "step" Tutors card for "inner joins" to "unit-1/topic-01" of "Mobile"
      Then "Mobile" shall hold "unit-1/topic-01/book-01-lab-01/01.01.md" starting "# Inner joins"
      And its file "unit-1/topic-01/book-01-lab-01/img/orders.png" shall be the one its course's site serves, "png:orders"
      And only the step's own picture shall have been downloaded

    Scenario: A card only goes into a topic
      When the lecturer adds the first Tutors card for "git" to "" of "Mobile"
      Then the command shall print "A Tutors card goes in a topic. Open the topic and add it there."

  @stu-0517 @ears-ubiquitous
  Rule: The Studio shall carry the writing of each Tutors card's course inside itself, and download a card's pictures, PDFs and archives from its course's site only when the card is added.

    Scenario: The writing inside Studio, the files from the course's site
      Given the window, the browser preview and the command line
      Then each shall read a course's writing from inside Studio
      And the window may download only from Tutors courses' Netlify sites

    Scenario: Nothing is downloaded until a card is added
      When the lecturer searches the Tutors cards for "joins"
      Then nothing shall have been downloaded

  @stu-0518 @ears-unwanted
  Rule: If a file of a Tutors card can't be downloaded when the card is added, then the Studio shall add the card without that file and name it.

    Scenario: A PDF the course's site no longer has
      When the lecturer adds the first Tutors card for "git" to "unit-1/topic-01" of "Mobile"
      Then the command shall print "Studio couldn't download this file, so the copy is without it: talk-1-git/git.pdf."
      And "Mobile" shall hold "unit-1/topic-01/talk-02-git/talk.md" starting "# Why git"

  @stu-0519 @ears-unwanted
  Rule: If the lecturer adds a whole course card to a topic, then the Studio shall add nothing and say to pick its topics, talks or labs instead.

    Scenario: A whole course
      When the lecturer adds the first Tutors card for "full stack" to "unit-1/topic-02" of "Mobile"
      Then the command shall print "Full Stack Web Development is a whole course. Pick its topics, talks or labs instead."

  @stu-0602 @ears-event
  Rule: When a harvest of Tutors cards is carried inside it, the Studio shall put a placeholder in place of each AWS key and of the password in each address that the courses' writing prints.

    Scenario: A course that prints its keys
      Given a harvest whose course prints an AWS key and a database address with its password
      When that harvest is carried inside Studio
      Then the writing Studio carries shall hold placeholders and neither the key nor the password
      And carrying it again shall change nothing

    Scenario: What Studio carries now
      When the writing inside Studio is put through the same check
      Then nothing in it shall need a placeholder
