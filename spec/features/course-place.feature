Feature: Where a new course goes
  As a lecturer making a course
  I want it made in my courses folder, in a folder named after it, without choosing a folder each time
  So that Create course creates the course, and my courses live together

  Scenarios drive the use case every create path in the app calls for its place, then make the course with the
  same use case as the headless `new` command, over a temporary folder on disk.

  @stu-0462 @ears-state
  Rule: While a home folder is set, the Studio shall make each new course in a folder named after the course inside the home folder, without asking for a folder.

    Scenario: Create course goes straight to the home folder
      Given Studio's home folder is a folder called "Courses"
      When the lecturer creates "Web Development II" from the reference course "web-dev-2"
      Then no folder chooser shall have opened
      And "Courses" shall hold a course folder "web-development-ii"

  @stu-0463 @ears-event
  Rule: When a lecturer creates a course while no home folder is set, the Studio shall ask for a folder once, keep it as the home folder, and make the course's folder inside it.

    Scenario: The first course sets home
      Given Studio has no home folder
      And the lecturer would pick a folder called "Teaching"
      When the lecturer creates "Web Development II" from the reference course "web-dev-2"
      Then the folder chooser shall have opened once, asking "Choose Studio's home folder, where your courses live"
      And Studio's home folder shall be "Teaching"
      And "Teaching" shall hold a course folder "web-development-ii"

  @stu-0464 @ears-event
  Rule: When the lecturer chooses Put it somewhere else on New course and picks a folder, the Studio shall make that course's folder there and leave the home folder as it is.

    Scenario: One course somewhere else
      Given Studio's home folder is a folder called "Courses"
      When the lecturer puts the course in a folder called "Archive" and creates "Web Development II" from the reference course "web-dev-2"
      Then "Archive" shall hold a course folder "web-development-ii"
      And Studio's home folder shall be "Courses"
      And "Courses" shall hold nothing

  @stu-0465 @ears-ubiquitous
  Rule: The Studio shall name, on New course's last step, the folder it will make for the course.

    Scenario: A Windows home folder
      Then New course shall say "Studio will make the folder C:\Users\leigh\Courses\web-development-ii." for "Web Development II" with home "C:\Users\leigh\Courses"

    Scenario: No home folder yet
      Then New course shall say "Studio has no home folder yet: it will ask where your courses live, keep that as home, and make web-development-ii there." for "Web Development II" with no home

  @stu-0466 @ears-unwanted
  Rule: If the lecturer cancels the folder chooser while no home folder is set, then the Studio shall create nothing and keep no home folder.

    Scenario: Cancelled
      Given Studio has no home folder
      And the lecturer would cancel the folder chooser
      When the lecturer creates "Web Development II" from the reference course "web-dev-2"
      Then nothing shall have been created
      And Studio shall still have no home folder
