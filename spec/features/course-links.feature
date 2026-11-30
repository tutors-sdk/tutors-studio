Feature: Links to other courses in the library
  As a lecturer whose library holds a portfolio of courses
  I want a card that only links to another course to lead me to that course's lectures and labs
  So that what I add is the material, not a link back to where it came from

  A portfolio's cards are web links that open another Tutors course. Copying one copies only the link (Leigh,
  2026-11-30). Scenarios drive the headless `library` and `compose` commands over a library folder on disk, and the
  library's own lookup of the course a link opens.

  Background:
    Given a library folder holding a new course "Teaching Portfolio" at "portfolio" whose module unit links "Classic Design Patterns" to "https://tutors.dev/course/edeleastar-patterns"
    And a new course "Design Patterns" at "patterns" in the same library folder

  @stu-0453 @ears-state
  Rule: While a web item of a library course links to another Tutors course, the Studio shall show it as a link to that course and offer neither it nor a week or unit holding it to pick.

    Scenario: The portfolio's card, and the unit holding it
      When the lecturer searches the library for items
      Then the command shall list "  Web link: Classic Design Patterns (side/web-02), links to the course edeleastar-patterns" and "  Side unit: Module (side), holds 1 link to other courses"

    Scenario: A week's library search leaves the card out
      When the lecturer searches the library for "classic design"
      Then the command shall say nothing in the library is called "classic design"

  @stu-0454 @ears-event
  Rule: When the lecturer chooses a link to another course that is in the library, the Studio shall show that course's weeks, lectures and labs to pick from.

    Scenario: The card opens the course in the library
      When the lecturer searches the library for items
      Then the card "Classic Design Patterns" shall open "Design Patterns", whose "Week 1 lab" can be picked

  @stu-0455 @ears-unwanted
  Rule: If a lecturer picks a link to another course, or a week or unit holding one, then the Studio shall copy nothing and say to pick its lectures and labs from that course.

    Scenario: Picking the card
      When the lecturer composes "Mixed" from "portfolio:side/web-02@0"
      Then the command shall print a line starting "Classic Design Patterns in Teaching Portfolio is a link to the course edeleastar-patterns, not material to copy."
      And no course shall have been made
