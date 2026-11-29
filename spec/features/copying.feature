Feature: Added files are copies
  As a lecturer adding my own files to a course
  I want Studio to work on its own copy of each one
  So that removing something from the course never touches the file I added it from

  Scenarios run on disk: a course folder and the lecturer's own folder of material beside it, through the
  headless `load`, `picture`, `details` and `arrange` commands and the upload and drop plans the window uses.
  Every change is an accepted plan (ADR 0004); removals go to .tutors-bin (ADR 0032). ADR 0073.

  Background:
    Given a course on disk with a week and a lecture
    And the lecturer's own folder holding "slides.pdf", "diagram.png" and "week-1/talk-1-intro.pdf"

  @stu-0373 @ears-ubiquitous
  Rule: The Studio shall add a file from the lecturer's computer, a library or a folder of material by writing a copy of it into the course folder, leaving the original where it was, unchanged.

    Scenario: Slides uploaded to a lecture
      When the lecturer uploads "slides.pdf" from their folder to "topic-01/talk-01-html"
      Then the course shall hold its own copy of "slides.pdf" in "topic-01/talk-01-html"
      And the lecturer's own folder shall be unchanged

    Scenario: A card picture
      When the lecturer makes "diagram.png" from their folder the picture for "topic-01"
      Then the course shall hold its own copy of "diagram.png" in "topic-01"
      And the lecturer's own folder shall be unchanged

    Scenario: A folder of material made into a course
      When the lecturer loads their folder as a new course "Web Basics"
      Then the new course shall hold its own copy of "week-1/talk-1-intro.pdf"
      And the lecturer's own folder shall be unchanged

  @stu-0374 @ears-event
  Rule: When a lecturer removes something Studio added, the Studio shall move only the course's copy to the bin and leave the original unchanged.

    Scenario: Uploaded slides removed
      When the lecturer uploads "slides.pdf" from their folder to "topic-01/talk-01-html"
      And the lecturer removes the uploaded "slides.pdf" from "topic-01/talk-01-html"
      Then the course's bin shall hold "slides.pdf"
      And the lecturer's own folder shall be unchanged

    Scenario: A week dragged from My files removed
      When the lecturer drags "week-1" from My files onto "topic-01"
      And the lecturer removes what the drag added
      Then the lecturer's own folder shall be unchanged

    Scenario: A card picture taken off
      When the lecturer makes "diagram.png" from their folder the picture for "topic-01"
      And the lecturer asks for the usual icon on "topic-01"
      Then the course's bin shall hold "diagram.png"
      And the lecturer's own folder shall be unchanged

    Scenario: A week of a course made from material removed
      When the lecturer loads their folder as a new course "Web Basics"
      And the lecturer removes the first week of the new course
      Then the lecturer's own folder shall be unchanged

  @stu-0375 @ears-unwanted
  Rule: If a change would write, move or remove a file inside a folder that is a link to somewhere else, then the Studio shall refuse it, change nothing and name the linked folder.

    Scenario: A file inside a linked folder isn't removed
      Given the course's "topic-02" is a link to the lecturer's own folder
      When the lecturer arranges "remove topic-02/slides.pdf"
      Then the command shall say "topic-02 is a link to a folder outside the course"
      And the lecturer's own folder shall be unchanged

    Scenario: The linked folder itself goes to the bin as a link
      Given the course's "topic-02" is a link to the lecturer's own folder
      When the lecturer arranges "remove topic-02"
      Then the course shall have no "topic-02"
      And the lecturer's own folder shall be unchanged

  @stu-0376 @ears-event
  Rule: When the Studio writes a file in the course where a link to another file stands, the Studio shall replace the link with its own file and leave the file the link pointed at unchanged.

    Scenario: The course page is a link to the lecturer's own file
      Given the course's "course.md" is a link to "notes.md" in the lecturer's own folder
      When the lecturer sets the details 'title=Web Development 2'
      Then the course's "course.md" shall be a file of its own that names "Web Development 2"
      And the lecturer's own folder shall be unchanged
