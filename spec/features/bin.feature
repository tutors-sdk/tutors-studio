Feature: The bin, out of git and emptied only when asked
  As a lecturer who removes things from a course
  I want what I removed kept out of my course's repository, and a way to clear it out for good
  So that my repository holds only the course, and the bin doesn't grow forever

  Scenarios drive the headless `new`, `push`, `ignore-build`, `empty-bin`, `arrange` and `undo` commands, with the
  real git adapter over a fake of the computer's git, and on disk where a link matters (ADR 0074).

  @stu-0381 @ears-ubiquitous
  Rule: The Studio shall write /.tutors-bin/ into the .gitignore of every course it makes and into the standard setup a course without it gets.

    Scenario: A new course leaves its bin out of git
      When the lecturer makes a new course "Web Development"
      Then the new course's .gitignore shall leave out "/.tutors-bin/"
      And the new course's .gitignore shall leave out "/json/"

    Scenario: A course of material leaves its bin out of git
      When the lecturer loads a folder of material as a new course "Web Basics"
      Then the new course's .gitignore shall leave out "/.tutors-bin/"

  @stu-0382 @ears-unwanted
  Rule: If the course's .gitignore does not leave out the bin, then the Studio shall commit nothing and offer the plan that adds it.

    Scenario: A course whose .gitignore leaves out only json
      Given a course in a git repository whose .gitignore leaves out only "json/"
      When the lecturer pushes with the message "Week 3 slides"
      Then the command shall print a line saying "doesn't leave out the generated json/ folder and the bin"
      And git shall have changed nothing
      When the lecturer accepts the plan that leaves the build and the bin out of git
      Then the course's .gitignore shall hold "json/" once and "/.tutors-bin/" once
      And a push with the message "Week 3 slides" shall now succeed

  @stu-0383 @ears-event
  Rule: When a lecturer pushes a course whose bin was committed before, the Studio shall take the bin off git's list and leave its files in the course folder.

    Scenario: A bin committed before Studio left it out
      Given a course in a git repository whose bin holds "old-slides.pdf"
      When the lecturer pushes with the message "Week 3 slides"
      Then git shall first have run "rm -r --cached --ignore-unmatch --quiet -- .tutors-bin"
      And the course shall still have ".tutors-bin/old-slides.pdf"

  @stu-0384 @ears-event
  Rule: When a lecturer asks to empty the bin, the Studio shall show a plan that says how many files it deletes and that they can't be put back.

    Scenario: Two removed things in the bin
      Given a course whose bin holds "old-slides.pdf" and "talk-00-old/talk.md"
      When the lecturer asks to empty the bin
      Then the command shall print "Plan: Empty the bin: delete 2 files for good."
      And the command shall print a line saying "This can't be put back"

    Scenario: An empty bin
      Given a course with nothing in its bin
      When the lecturer asks to empty the bin
      Then the command shall print "The bin is empty: there is nothing to delete."

    Scenario: Emptying the bin isn't in Changes as something to put back
      Given a course whose bin holds "old-slides.pdf" and "talk-00-old/talk.md"
      When the lecturer asks to empty the bin
      And the lecturer puts back the latest change
      Then the command shall print "Emptying the bin can't be put back: the files it deleted are gone."

  @stu-0385 @ears-event
  Rule: When a lecturer accepts emptying the bin, the Studio shall delete everything inside the course's bin, taking a link as itself, and nothing outside it.

    Scenario: Everything in the bin goes, and the course stays
      Given a course on disk whose bin holds a removed lecture, a removed file and a link to the lecturer's own folder
      When the lecturer asks to empty the bin
      Then the bin shall be empty
      And the course's week and lecture shall be as they were
      And the lecturer's own folder shall be as it was

  @stu-0386 @ears-unwanted
  Rule: If a plan would delete anything outside the course's bin, or delete and change other files in one go, then the Studio shall refuse it whole before anything changes.

    Scenario: A delete outside the bin
      Given a course whose bin holds "old-slides.pdf" and "talk-00-old/talk.md"
      When a plan to delete "topic-01/topic.md" is applied
      Then it shall be refused as "delete-outside-bin"
      And the course shall be unchanged

    Scenario: The bin itself
      Given a course whose bin holds "old-slides.pdf" and "talk-00-old/talk.md"
      When a plan to delete ".tutors-bin" is applied
      Then it shall be refused as "delete-outside-bin"
      And the course shall be unchanged

    Scenario: A delete beside a write
      Given a course whose bin holds "old-slides.pdf" and "talk-00-old/talk.md"
      When a plan to delete ".tutors-bin/old-slides.pdf" and write "topic-01/new.md" is applied
      Then it shall be refused as "delete-with-changes"
      And the course shall be unchanged
