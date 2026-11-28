Feature: Removing anything from a course
  As a lecturer tidying my course
  I want to remove any part of it, and see the plan first
  So that nothing I don't want stays, and nothing I remove is lost

  Scenarios drive the headless `arrange remove`, `files` and `picture-off` commands over an in-memory
  course. Every removal is applied only as an accepted plan (ADR 0004) and moves what it takes into
  .tutors-bin (ADR 0032), where Changes can put it back.

  @stu-0366 @ears-ubiquitous
  Rule: The Studio shall offer Remove to the bin for every week, unit, item and folder the course map shows, other than the course itself and the bin.

    Scenario: Everything on the map but the course can be removed
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      Then every folder on the course map but the course shall offer Remove
      And the course and the bin shall not offer Remove

  @stu-0367 @ears-event
  Rule: When a lecturer removes a folder Tutors leaves out or doesn't know, the Studio shall show a plan that moves it, with everything in it, into the course's bin and deletes nothing.

    Scenario: A folder Tutors leaves out removed
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer arranges "remove drafts"
      Then the command shall print 'Done: Remove "drafts" to the bin.'
      And the course shall have ".tutors-bin/drafts/old-slides.pdf"
      And the course shall have no "drafts/old-slides.pdf"

    Scenario: A folder of pictures inside a note removed
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer arranges "remove topic-01/note-01-reading/img"
      Then the course shall have ".tutors-bin/img/diagram.png"
      And the course shall have "topic-01/note-01-reading/note.md"

  @stu-0368 @ears-ubiquitous
  Rule: The Studio shall list the pages and the other files directly in the folder on screen, each with Remove.

    Scenario: A lecture's page and slides
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer lists the files in "topic-01/talk-01-html"
      Then the command shall print "Page: topic-01/talk-01-html/talk.md"
      And the command shall print "File: topic-01/talk-01-html/slides.pdf"

  @stu-0369 @ears-event
  Rule: When a lecturer removes a page or a file, the Studio shall show a plan that moves only that file into the course's bin and deletes nothing.

    Scenario: A lecture's slides removed
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer arranges "remove topic-01/talk-01-html/slides.pdf"
      Then the command shall print 'Done: Remove "slides.pdf" to the bin.'
      And the course shall have ".tutors-bin/slides.pdf"
      And the course shall still have "topic-01/talk-01-html/talk.md"

    Scenario: The removed slides put back
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer arranges "remove topic-01/talk-01-html/slides.pdf"
      And the lecturer undoes the latest change
      Then the course shall have "topic-01/talk-01-html/slides.pdf"

  @stu-0370 @ears-event
  Rule: When a lecturer asks for the usual icon on a card, the Studio shall show a plan that moves the card's picture to the bin and takes any icon out of the card's settings.

    Scenario: A lecture's picture taken away
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer asks for the usual icon on "topic-01/talk-01-html"
      Then the command shall print 'Done: Show the usual icon on the card for "HTML".'
      And the course shall have ".tutors-bin/talk.png"
      And the card for "topic-01/talk-01-html" shall show the usual icon

    Scenario: A week's icon taken away
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer asks for the usual icon on "topic-01"
      Then "topic-01/topic.md" shall read "# Week 1\n"

  @stu-0371 @ears-unwanted
  Rule: If a lecturer asks for the usual icon on a card that already shows it, then the Studio shall change nothing and say there is no picture to remove.

    Scenario: A reading already shows the usual icon
      Given a course with a week, a lecture, a folder Tutors leaves out and a folder of pictures
      When the lecturer asks for the usual icon on "topic-01/note-01-reading"
      Then the command shall print "This card already shows the usual icon for its kind. There is no picture to remove."
      And the course shall be as it was
