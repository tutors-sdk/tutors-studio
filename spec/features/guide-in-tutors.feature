Feature: The Studio guide in Tutors
  As a lecturer opening the Tutors inside Studio
  I want the Studio guide on Tutors' home page from the start
  So that I see a whole course in Tutors before I have made one of my own

  Studio carries the guide built for Tutors (pnpm bundle guide), serves it on this computer only and lists it on the
  reader's home page in the Tutors window, beside the library and the courses read there (ADR 0078).

  @stu-0426 @ears-event
  Rule: When the lecturer opens Tutors' home page in the Tutors window, the Studio shall list the Studio guide there, served on this computer only, beside the courses already listed.

    Scenario: Tutors' home page
      Given the Tutors reader inside Studio
      And the Studio guide built for Tutors
      And Tutors' home page already lists a course called "Reference course"
      When the lecturer opens Tutors' home page
      Then Tutors' home page shall list "Tutors Studio guide", served on 127.0.0.1
      And the guide's build shall answer there, with the header a reader elsewhere needs
      And Tutors' home page shall still list "Reference course"

  @stu-0427 @ears-ubiquitous
  Rule: The Studio shall carry the Studio guide already built for Tutors, so the guide opens in Tutors with nothing to build.

    Scenario: Built into the installer
      Then every build of the app with the reader shall carry the guide's build as a resource
      And the release and the desktop journeys shall build the guide before the app

  @stu-0428 @ears-unwanted
  Rule: If this copy of Studio carries no built guide, then the Studio shall open Tutors' home page as before and list no guide.

    Scenario: No guide in this copy
      Given the Tutors reader inside Studio
      And a copy of Studio without the guide built
      When the lecturer opens Tutors' home page
      Then Tutors' home page shall open
      And Tutors' home page shall list no guide

  @stu-0429 @ears-event
  Rule: When the Studio lists the library in Tutors, the Studio shall leave the Studio guide listed on Tutors' home page.

    Scenario: The library joins the guide
      Given the Tutors reader inside Studio
      And the Studio guide built for Tutors
      When the lecturer opens Tutors' home page
      And the Studio lists a library course called "Web Development" in Tutors
      Then Tutors' home page shall list "Tutors Studio guide"
      And Tutors' home page shall list "Web Development"

  @stu-0430 @ears-event
  Rule: When the lecturer views a course in the Tutors window, the Studio shall serve the Studio guide too, so the guide listed on Tutors' home page still opens.

    Scenario: From a course
      Given the Tutors reader inside Studio
      And the Studio guide built for Tutors
      When the lecturer views a course in the Tutors window
      Then the guide's build shall answer there, with the header a reader elsewhere needs

  @stu-0431 @ears-unwanted
  Rule: If the Studio serves the Studio guide on another port than before, then the Studio shall list the guide once on Tutors' home page, in place of its old entry.

    Scenario: Another port
      Given the Studio guide built for Tutors
      And Tutors' home page lists the guide served on port 8291
      When the Studio lists the guide served on port 8290
      Then Tutors' home page shall list "Tutors Studio guide" once, served on port 8290

  @stu-0432 @ears-event
  Rule: When the lecturer opens Tutors' home page in their web browser, the Studio shall open it through a page of its own on the reader inside Studio that lists the Studio guide there and goes on to the home page.

    Scenario: Tutors in the browser
      Given the Tutors reader inside Studio
      And the Studio guide built for Tutors
      And Tutors opens in the browser
      When the lecturer opens Tutors' home page
      Then the browser shall open Studio's own page on the reader inside Studio
      And Studio's window shall be allowed to open that page in the browser
      And Tutors' home page shall list "Tutors Studio guide", served on 127.0.0.1

  @stu-0441 @ears-event
  Rule: When the lecturer opens the Studio guide from the start screen, the Studio shall show the guide it carries in Tutors on this computer, asking for no folder and building nothing.

    Scenario: Open the Studio guide
      Given the Tutors reader inside Studio
      And the Studio guide built for Tutors
      And Tutors opens in the browser
      When the lecturer opens the Studio guide
      Then the browser shall open the guide in the reader inside Studio
      And Studio's window shall be allowed to open that page in the browser
      And the guide's build shall answer there, with the header a reader elsewhere needs

  @stu-0442 @ears-unwanted
  Rule: If this copy of Studio carries no guide built for Tutors, then the Studio shall say so when the lecturer opens the Studio guide, and open nothing.

    Scenario: No guide in this copy
      Given the Tutors reader inside Studio
      And a copy of Studio without the guide built
      And Tutors opens in the browser
      When the lecturer opens the Studio guide
      Then Studio shall say "This copy of Studio carries no guide for Tutors. Install Studio again to get it back, or, in Studio run from source, build it with pnpm bundle guide."
      And the browser shall open nothing

  @stu-0443 @ears-ubiquitous
  Rule: The Studio shall carry the Studio guide built with every lab step's address inside its lab, so each lab opens in Tutors.

    Scenario: Lab steps where Tutors looks for them
      Then a lab whose steps carry the folder the course was built in shall be refused
      And a lab whose steps sit inside it shall pass
      And the guide shall be built outside any folder with a dot in its name
