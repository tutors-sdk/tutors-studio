Feature: Card pages
  As a lecturer writing about a week
  I want Studio to show me which files Tutors reads only as a card
  So that I don't write a page students never see

  Scenarios drive the authoring use cases the app's card editor calls, over an in-memory course made the way
  New course makes one: weeks inside units, each week's topic.md with its icon between --- lines.

  @stu-0470 @ears-event
  Rule: When a lecturer opens a page Tutors reads only as a card, the Studio shall show it as the card's title and the line under the title, not as a page to write.

    Scenario: A week's topic.md opens as its card
      Given a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing
      When the lecturer opens "unit-1/topic-03/topic.md" to write
      Then Studio shall open it as the week's card titled "Week 3: Loops" with the line "This week we look at for and while loops."
      And the card's other writing shall start with "## Reading"

    Scenario: A note opens as a page
      Given a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing
      When the lecturer opens "unit-1/topic-03/note-01/note.md" to write
      Then Studio shall open it as a page to write

    Scenario: The course's own page opens as a page
      Given a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing
      When the lecturer opens "course.md" to write
      Then Studio shall open it as a page to write

  @stu-0471 @ears-event
  Rule: When the lecturer saves a card, the Studio shall plan the title as the file's first line and the line under the title as the line after it, keeping the settings at the file's top.

    Scenario: A new title and summary for a week
      Given a course whose week "unit-1/topic-01" has a topic.md with a title and a summary
      When the lecturer saves the card of "unit-1/topic-01/topic.md" as "Week 1: Hello Java" with the line "Install the JDK and say hello."
      And accepts the plan
      Then "unit-1/topic-01/topic.md" shall be the icon settings, then "# Week 1: Hello Java", a blank line and "Install the JDK and say hello."

  @stu-0472 @ears-event
  Rule: When a week's, unit's or side's card holds writing after the line under its title, the Studio shall offer to move that writing into a new note beside the card, in the same plan that saves the card.

    Scenario: The week's writing moves into a note
      Given a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing
      When the lecturer opens "unit-1/topic-03/topic.md" to write
      And saves the card as it is, moving the rest of its writing
      Then the plan shall say it moves the writing into "unit-1/topic-03/note-02/note.md"
      When the lecturer accepts the plan
      Then "unit-1/topic-03/topic.md" shall hold only the icon settings, the title and the line under it
      And "unit-1/topic-03/note-02/note.md" shall hold the writing that was below the line

    Scenario: A talk's card has no note to move into
      Given a course whose talk "unit-1/topic-01/talk-01" has a talk.md with more writing
      When the lecturer opens "unit-1/topic-01/talk-01/talk.md" to write
      And saves the card as it is, moving the rest of its writing
      Then Studio shall say "There are no changes to save."

  @stu-0473 @ears-unwanted
  Rule: If the lecturer saves a card without moving its other writing, then the Studio shall keep that writing in the file as it was.

    Scenario: A new title keeps the writing below
      Given a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing
      When the lecturer opens "unit-1/topic-03/topic.md" to write
      And saves the card titled "Week 3: Loops and arrays" without moving the rest of its writing
      And accepts the plan
      Then "unit-1/topic-03/topic.md" shall start with the icon settings and "# Week 3: Loops and arrays"
      And "unit-1/topic-03/topic.md" shall still hold the writing that was below the line
      And no note shall have been added to "unit-1/topic-03"

  @stu-0474 @ears-ubiquitous
  Rule: The Studio shall list a page Tutors reads only as a card as the folder's Card, with Edit the card in place of Write.

    Scenario: A week's pages
      Given a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing
      When the lecturer lists the pages of "unit-1/topic-03"
      Then "unit-1/topic-03/topic.md" shall be listed as a card

    Scenario: A note's page
      Given a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing
      When the lecturer lists the pages of "unit-1/topic-03/note-01"
      Then "unit-1/topic-03/note-01/note.md" shall be listed as a page

  @stu-0475 @ears-event
  Rule: When writing moves from a card into a note, the Studio shall title the note with the writing's first heading, or with the card's title when the writing starts with no heading, and point its relative links one folder up.

    Scenario: Writing that starts with a heading
      Then the note made from "## Reading\n\nSee ![the loop](img/loop.png) and [the docs](https://docs.oracle.com)." under the card "Week 3" shall be "# Reading\n\nSee ![the loop](../img/loop.png) and [the docs](https://docs.oracle.com).\n"

    Scenario: Writing with no heading
      Then the note made from "Bring a laptop." under the card "Week 3" shall be "# Week 3\n\nBring a laptop.\n"
