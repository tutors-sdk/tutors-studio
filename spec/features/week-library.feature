Feature: Adding from my library inside a week
  As a lecturer working on a week of my course
  I want to search my library by name from the week itself, and add what I find to it
  So that reusing material is part of building the week, not a trip to another screen

  Scenarios drive the headless `library --find` and `borrow` commands over a library folder and a course folder
  on disk, through the same index and plan the week's Add from your library calls, and the library screen's
  choice of course through the same function the screen calls (Leigh, 2026-11-30). The week's panel itself is
  driven in tests/ui/week-library.test.ts.

  Background:
    Given a library folder holding a new course "Web Development" at "web-dev"
    And a course of my own, "Mobile", with 2 weeks

  @stu-0445 @ears-state
  Rule: While a week of an open course is shown and the Studio has a library, the Studio shall offer Add from your library on the week, which searches the library by name and adds what it finds to that week.

    Scenario: A week's page offers the library
      Given the page of a week, with a library
      Then it shall offer "Add from your library" on a week that students will see

  @stu-0446 @ears-event
  Rule: When the lecturer types words into a week's library search, the Studio shall list the weeks and items of ready library courses whose names have a word starting with each word typed, titles that start with the words first, at most 25, each with its week and course.

    Scenario: Searching by the start of words
      When the lecturer searches the library for "lab 2"
      Then the command shall print "Lab: Week 2 lab, from Week 2, Web Development (web-dev:unit-1/topic-02/lab-01)"
      And the command shall print "1 match."

    Scenario: A title that starts with the words comes first
      When the lecturer searches the library for "week 1"
      Then the first match shall be "Topic: Week 1, from Web Development (web-dev:unit-1/topic-01)"
      And the command shall print "3 matches."

    Scenario: Nothing called that
      When the lecturer searches the library for "zebra"
      Then the command shall say nothing in the library is called "zebra"

  @stu-0460 @ears-event
  Rule: When the lecturer presses Add to this week on something found in a week's library search, the Studio shall copy it into that week and save it at once, saying what it copied and that Changes can put it back.

    Scenario: A lab found by name, added to week 2
      When the lecturer searches the library for "lab 1"
      And adds the first match to "unit-1/topic-02" of "Mobile"
      Then the command shall also print a line starting "Studio copies each item into this course's folder."
      And "Mobile" shall hold "unit-1/topic-02/book-01/00.Setup.md"
      And the library folder shall be as it was

  @stu-0448 @ears-state
  Rule: While the Studio has never looked through the lecturer's library folders, a week's library search shall say so and offer to look through them now.

    Scenario: A library never looked through
      Given the page of a week, with a library
      Then it shall say "Studio hasn't looked through your library folders yet." and offer "Look through my library"

  @stu-0449 @ears-event
  Rule: When the lecturer chooses one of their courses, or a new course, in the library's Add picks to, the Studio shall add picks to that course and keep every pick made so far, each placed where that course can take it.

    Scenario: From a new course to one of mine, and back
      Given the lecturer picked week 2 and the week 1 lab of "Web Development" for a new course
      When the lecturer chooses "Mobile" in Add picks to
      Then week 2 shall go in "A new topic at the end of the course" and the lab in "Weeks 1–2: Week 1"
      And the lecturer chooses "A new course" in Add picks to
      And week 2 shall go in week 1 of the new course and the lab in week 1

  @stu-0468 @ears-event
  Rule: When the lecturer opens Your library with a course open, the Studio shall offer in Add picks to every course on the lecturer's list of courses as well as a new course, with the open course chosen.

    Scenario: A course reopened when Studio starts
      Given Studio reopened "Mobile" as it started, and the lecturer's courses are "Mobile" and "Games"
      When the lecturer opens Your library
      Then Add picks to shall offer "A new course", "Mobile" and "Games", with "Mobile" chosen
