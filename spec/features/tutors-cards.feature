Feature: Adding a card from Tutors to a topic
  As a lecturer working on a topic of my course
  I want to find courses and topics other lecturers publish on Tutors, and add one to my topic
  So that students can open good material that already exists, without my copying anyone's work

  Scenarios drive the headless `cards` command over a course folder on disk and a cards file in the harness's
  tutors-card-catalogue/1 shape, through the same use cases the topic's Add a card from Tutors calls (ADR 0080).
  The panel itself is driven in tests/ui/tutors-cards.test.ts.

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

  @stu-0502 @ears-event
  Rule: When the lecturer presses Add to this topic on a Tutors card, the Studio shall add a link to that topic whose card has the card's title and summary and whose address is the card's page on Tutors, and save it at once.

    Scenario: A topic card added to week 1
      When the lecturer adds the first Tutors card for "git" to "unit-1/topic-01" of "Mobile"
      Then "Mobile" shall hold a link at "unit-1/topic-01/web-01-git-and-github" to "https://tutors.dev/topic/full-stack-web/unit-1/topic-01"
      And its card shall read "# Git and GitHub" then "Version control from the first day. From Full Stack Web Development on Tutors."

    Scenario: A card only goes into a topic
      When the lecturer adds the first Tutors card for "git" to "" of "Mobile"
      Then the command shall print "A Tutors card goes in a topic. Open the topic and add it there."

  @stu-0503 @ears-ubiquitous
  Rule: The Studio shall copy nothing of a Tutors card's course into a lecturer's course but the card's title, summary, icon and address.

    Scenario: A course card added keeps its icon and nothing else
      When the lecturer adds the first Tutors card for "full stack" to "unit-1/topic-02" of "Mobile"
      Then the link's folder shall hold only "web.md" and "weburl"
      And its card shall start with the icon "fluent:globe-24"

    Scenario: Each card found names the page it links to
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

  @stu-0507 @ears-event
  Rule: When the lecturer adds a Tutors card from Your library with a course open, the Studio shall add it as a link to the topic of that course they chose for it, the first topic unless they chose another, and save it at once.

    Scenario: The open course's topics to choose from
      When Your library is shown with "Mobile" open
      Then a card can go into "Week 1" or "Week 2"

    Scenario: A card added to the topic chosen
      When the lecturer adds the first Tutors card for "sql" to "unit-1/topic-02" of "Mobile"
      Then "Mobile" shall hold a link at "unit-1/topic-02/web-01-sql-queries" to "https://tutors.dev/topic/intro-databases/topic-01"

  @stu-0508 @ears-ubiquitous
  Rule: The Studio shall carry the Tutors cards harvested from the Tutors catalogue inside itself, so a lecturer searches and adds them with no network.

    Scenario: The cards inside Studio
      When the lecturer asks for the Tutors cards Studio carries
      Then they shall be a card catalogue of more than 300 courses
      And the window, the browser preview and the command line shall all read them from inside Studio

    Scenario: A newer harvest carried inside Studio
      Given a newer harvest of 2 courses
      When it is carried inside Studio
      Then Studio shall carry 2 course cards
      And a file that isn't a card catalogue shall be refused, leaving the cards Studio carries as they were

  @stu-0509 @ears-event
  Rule: When the release harness has harvested Tutors cards that differ from the ones the Studio carries, the Studio's cards bot shall open a pull request that carries the new harvest inside the Studio.

    Scenario: The cards bot after each weekly harvest
      Given the cards bot
      Then it shall run on Mondays after the harness's harvest
      And it shall carry the harness's latest harvest inside Studio and open a pull request when the cards changed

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

  @stu-0512 @ears-event
  Rule: When the lecturer adds a talk, lab, note or lab step card to a topic, the Studio shall add a link to that page on Tutors whose card says what it is and the course it comes from, and save it at once.

    Scenario: A lab step added to a topic
      When the lecturer adds the first "step" Tutors card for "inner joins" to "unit-1/topic-01" of "Mobile"
      Then "Mobile" shall hold a link at "unit-1/topic-01/web-01-inner-joins" to "https://tutors.dev/lab/intro-databases/topic-01/joins-lab/01"
      And its card shall end with "# Inner joins" then "A step of Joins in practice in Introduction to Databases on Tutors."
      And its card shall start with the icon "fluent:beaker-24"

    Scenario: A talk added to a topic
      When the lecturer adds the first "item" Tutors card for "relational" to "unit-1/topic-02" of "Mobile"
      Then "Mobile" shall hold a link at "unit-1/topic-02/web-01-relational-design" to "https://tutors.dev/talk/intro-databases/topic-01/talk-1"
      And its card shall end with "# Relational design" then "Tables, keys and normal forms. A talk from SQL queries in Introduction to Databases on Tutors."
