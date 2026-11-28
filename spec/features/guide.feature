Feature: The Studio guide
  As a lecturer new to Studio
  I want Studio's own guide as a Tutors course I can open from the start screen
  So that I learn Studio from a course made the way mine will be, and see everything a course can show

  The guide is the course in guide/ (ADR 0072). Studio carries it inside it, makes it in a folder the lecturer
  picks the first time, and opens that folder afterwards. It is also published as a website beside the front door.

  @stu-0356 @ears-ubiquitous
  Rule: The start screen shall offer to open the Studio guide, a Tutors course about Studio that Studio carries inside it.

    Scenario: The start screen
      Given this copy of Studio carries the guide
      Then the start screen shall offer "Open the Studio guide"

  @stu-0357 @ears-event
  Rule: When the lecturer opens the Studio guide and Studio hasn't made it before, the Studio shall make the guide in a folder of its own through a plan, open it, and say that its changes touch none of the lecturer's own courses.

    Scenario: The first time
      Given Studio hasn't made the guide before
      When the lecturer opens the Studio guide and picks a folder for it
      Then the guide shall be made in the folder "tutors-studio-guide" through one plan
      And Studio shall open it and remember where it is
      And Studio shall say "This is the Studio guide, a Tutors course about Studio. Change anything in it to see what happens: your own courses are separate."

  @stu-0358 @ears-event
  Rule: When the lecturer opens the Studio guide and the folder Studio made it in is still there, the Studio shall open that folder as it is.

    Scenario: The guide again
      Given Studio made the guide before and the lecturer changed a page in it
      When the lecturer opens the Studio guide
      Then Studio shall open the same folder without asking for one
      And the page shall keep the lecturer's change

  @stu-0359 @ears-unwanted
  Rule: If the folder Studio made the guide in has gone, then the Studio shall make the guide again in a folder the lecturer picks.

    Scenario: The guide's folder was deleted
      Given Studio made the guide before and its folder has since been deleted
      When the lecturer opens the Studio guide and picks a folder for it
      Then the guide shall be made again there, and remembered there

  @stu-0360 @ears-event
  Rule: When the command line is asked for a new course with --guide, the Studio shall make the Studio guide in a folder called tutors-studio-guide inside the folder named, and write nothing if that folder is already there.

    Scenario: The guide from a terminal
      Given an empty folder
      When the command line runs "new <folder> --guide"
      Then the folder shall hold "tutors-studio-guide", a course called "Tutors Studio guide"

    Scenario: Never over a folder already there
      Given an empty folder
      And the command line has made the guide there
      When the command line runs "new <folder> --guide" again
      Then it shall say nothing was created, and exit with 1

  @stu-0361 @ears-ubiquitous
  Rule: The Studio guide shall pass Tutors' checks with no errors and no warnings.

    Scenario: The guide is checked
      When Tutors' rules check the guide
      Then they shall find nothing

  @stu-0362 @ears-ubiquitous
  Rule: The Studio guide shall hold every kind of learning object the Tutors reference course holds.

    Scenario: Every kind
      When the guide is read as Tutors reads it
      Then it shall hold a talk, a lab, a note, a notebook, a quiz, a tutorial, a web link, a GitHub link, an archive, a video, a podcast and a whiteboard
      And it shall hold a unit, a side unit, a panel note, a panel talk and a panel video
      And it shall hide one week behind a PIN, and have a calendar

  @stu-0363 @ears-ubiquitous
  Rule: The Studio guide shall walk a lecturer through Studio on two paths, everyday and advanced, the advanced one covering Advanced mode, AI agents, the command line and a development copy of Tutors.

    Scenario: The advanced path
      When the guide is read as Tutors reads it
      Then its week "Week 6: Advanced Studio" shall hold "Advanced mode", "Configuring AI agents", "Studio from a terminal" and "A development version of Tutors"

  @stu-0364 @ears-unwanted
  Rule: If a page of the Studio guide plays a video, then the Studio guide shall carry no note on that page that its video is still to come.

    Scenario: A video recorded
      When every page of the guide is read
      Then no page that plays a video shall say its video is to come
