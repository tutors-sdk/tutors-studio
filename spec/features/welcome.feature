Feature: The welcome on a first install
  As a lecturer opening Studio for the first time
  I want to say how I like to work, whether I want AI, and how Studio looks, before I start
  So that Studio fits me from the first screen, and I can change my mind later in Settings

  Scenarios drive the Settings use case over settings and a keychain in memory, and the window's own
  preferences (src/ui/studio-preferences.svelte.ts), which decide what the window shows (ADR 0077).

  @stu-0411 @ears-event
  Rule: When Studio opens with the welcome not yet done and no courses in its list, the Studio shall show the welcome instead of the start screen.

    Scenario: A first install
      Given a Studio that has never been opened
      When Studio opens
      Then the welcome shall show

  @stu-0412 @ears-event
  Rule: When the lecturer finishes the welcome, the Studio shall keep each answer as its setting, turning on Advanced mode for a power user, and show the start screen.

    Scenario: A power user who wants Claude
      Given a Studio that has never been opened
      When the lecturer finishes the welcome as a power user with AI assistance and Claude
      Then Advanced mode shall be on
      And AI assistance shall be on with "anthropic" chosen
      And the welcome shall not show
      And Studio opened again shall not show the welcome

    Scenario: Keeping it simple, without AI
      Given a Studio that has never been opened
      When the lecturer finishes the welcome keeping it simple without AI assistance
      Then Advanced mode shall be off
      And the helper shall be hidden
      And the welcome shall not show

  @stu-0413 @ears-state
  Rule: While AI assistance is off, the Studio shall hide the helper and every assistant, and offer nothing that asks an AI agent.

    Scenario: Claude chosen, then AI assistance turned off
      Given a lecturer who chose Claude and shows the helper
      When the lecturer turns AI assistance off
      Then the helper shall be hidden
      And no assistant shall be in use
      And the assistants on Check and publish shall be off

  @stu-0414 @ears-event
  Rule: When the lecturer turns AI assistance on or off in Settings, the Studio shall show or hide the helper and the assistants at once and keep the choice the next time it opens.

    Scenario: Off, and still off after a restart
      Given a lecturer who chose Claude and shows the helper
      When the lecturer turns AI assistance off in Settings
      Then the helper shall be hidden
      And Studio opened again shall still have AI assistance off

  @stu-0415 @ears-event
  Rule: When the lecturer skips the welcome, the Studio shall keep the basics with AI assistance on and not show the welcome again.

    Scenario: Skipping
      Given a Studio that has never been opened
      When the lecturer skips the welcome
      Then Advanced mode shall be off
      And AI assistance shall be on with "none" chosen
      And Studio opened again shall not show the welcome

  @stu-0416 @ears-state
  Rule: While a lecturer already has courses in Studio's list, the Studio shall open on the start screen without the welcome.

    Scenario: A lecturer from before the welcome
      Given a Studio whose list holds 2 courses and has never shown the welcome
      When Studio opens
      Then the welcome shall not show

  @stu-0417 @ears-event
  Rule: When the lecturer turns AI assistance back on, the Studio shall bring back the assistant chosen before it was turned off.

    Scenario: Claude comes back
      Given a lecturer who chose Claude and shows the helper
      When the lecturer turns AI assistance off
      And the lecturer turns AI assistance on
      Then the assistant in use shall be "anthropic"
      And the helper shall show

  @stu-0418 @ears-state
  Rule: While putting a course online through Netlify is not ready, the Studio shall say "Coming soon" wherever it would offer Netlify, and offer saving the course on this computer as the next action instead.

    Scenario: Netlify is coming soon
      Then Studio shall not offer Netlify yet
      And Studio shall say "Coming soon" beside "Put your course online with Netlify"
      And Studio shall say "For now Studio saves your course on this computer, checked and ready for Tutors."

  @stu-0419 @ears-state
  Rule: While Tutors in a window inside Studio is off, the Studio shall open Tutors, and a course live in it, in the web browser.

    Scenario: A new lecturer views their course in Tutors
      Given a Studio that has never been opened
      When the lecturer views their course in Tutors
      Then the course shall open in the web browser
      And no Tutors window shall open

    Scenario: Tutors' home page
      Given a Studio that has never been opened
      When the lecturer views Tutors locally
      Then Tutors' home page shall open in the web browser

  @stu-0420 @ears-event
  Rule: When the lecturer turns on Tutors in a window inside Studio, the Studio shall open Tutors in a window of its own from then on and keep the choice the next time it opens.

    Scenario: The Tutors window turned on in Settings
      Given a Studio that has never been opened
      When the lecturer turns on Tutors in a window inside Studio
      And the lecturer views their course in Tutors
      Then the course shall open in the Tutors window
      And nothing shall open in the web browser
      And Studio opened again shall still open Tutors in its window

    Scenario: Chosen in the welcome
      Given a Studio that has never been opened
      When the lecturer finishes the welcome with Tutors in a window inside Studio
      And the lecturer views their course in Tutors
      Then the course shall open in the Tutors window

  @stu-0421 @ears-ubiquitous
  Rule: The Studio shall show its home folder on the start screen, or say that none is set.

    Scenario: No home folder yet
      Given a Studio that has never been opened
      Then the start screen shall say "No home folder yet: Studio's chooser starts where you last chose a folder."
      And it shall offer "Set home"

    Scenario: A home folder
      Given a Studio whose home folder is "/Users/lecturer/Courses"
      Then the start screen shall say "Home: /Users/lecturer/Courses"
      And it shall offer "Change home"

  @stu-0422 @ears-event
  Rule: When the lecturer chooses Set home or Change home and picks a folder, the Studio shall make it the home folder and keep it the next time it opens.

    Scenario: Setting home
      Given a Studio that has never been opened
      When the lecturer chooses Set home and picks "/Users/lecturer/Courses"
      Then the start screen shall say "Home: /Users/lecturer/Courses"
      And Studio opened again shall have "/Users/lecturer/Courses" as its home folder

    Scenario: Changing home, then cancelling
      Given a Studio whose home folder is "/Users/lecturer/Courses"
      When the lecturer chooses Change home and cancels
      Then the start screen shall say "Home: /Users/lecturer/Courses"

    Scenario: Home chosen in the welcome
      Given a Studio that has never been opened
      When the lecturer finishes the welcome with the home folder "/Users/lecturer/Teaching"
      Then Studio opened again shall have "/Users/lecturer/Teaching" as its home folder

  @stu-0423 @ears-state
  Rule: While a home folder is set, the Studio shall start its folder chooser in it.

    Scenario: The chooser starts at home
      Given a Studio whose home folder is "/Users/lecturer/Courses"
      And the chooser would otherwise start beside the folder last chosen, "/Users/lecturer/Downloads"
      Then the folder chooser shall start in "/Users/lecturer/Courses"

    Scenario: No home yet
      Given a Studio that has never been opened
      And the chooser would otherwise start beside the folder last chosen, "/Users/lecturer/Downloads"
      Then the folder chooser shall start in "/Users/lecturer/Downloads"
