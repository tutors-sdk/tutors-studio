Feature: A queue of work for the helper, each task remembering where I asked
  As a lecturer building a course with an assistant
  I want to ask for work on one screen, move to another and ask for more, and check on it all as it goes
  So that I keep working while the assistant writes, and each piece of writing lands in the page I asked from

  @stu-0396 @ears-event
  Rule: When the lecturer asks the helper for work while earlier work is unfinished, the Studio shall add it to the end of the helper's queue and leave the lecturer free to go to another screen.

    Scenario: Asking twice without waiting
      Given Claude is chosen and allowed to read the course
      And Claude takes its time
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the lecturer closes the editor and goes to "Week 3: Forms"
      And the lecturer asks the helper "What should week 3 cover?"
      Then the queue shall hold "Fill in each heading" working and "What should week 3 cover?" waiting

  @stu-0397 @ears-ubiquitous
  Rule: The Studio shall do the helper's queued work one task at a time, in the order it was asked.

    Scenario: Three questions, in order
      Given Claude is chosen and allowed to read the course
      And Claude takes its time
      When the lecturer asks the helper "First?", "Second?" and "Third?" one after another
      Then Claude shall have been asked 1 time
      When Claude answers
      Then Claude shall have been asked 2 times
      When Claude answers the rest
      Then Claude shall have been asked "First?", "Second?" and "Third?" in that order

  @stu-0398 @ears-ubiquitous
  Rule: The Studio shall do each queued task with the screen, course, week, item and page as they stood when the lecturer asked, wherever the lecturer is when it runs.

    Scenario: Writing asked in week 2 runs while the lecturer is in week 3
      Given Claude is chosen and allowed to read the course
      And Claude takes its time
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the markdown editor
      When the lecturer asks the helper "Is this clear?"
      And the lecturer asks the helper to write "Fill in each heading"
      And the lecturer closes the editor and goes to "Week 3: Forms"
      And Claude answers the rest
      Then the second request to Claude shall carry "In the course: Week 2: Layout > Flexbox" and "## Why rows"
      And the second request to Claude shall not carry "Week 3: Forms"

  @stu-0399 @ears-state
  Rule: While the helper's queue holds work, the helper shall show how many tasks are working, waiting, ready or finished, and list each with where it was asked and how it stands.

    Scenario: How the queue reads
      Then a queue of 1 working, 2 waiting and 1 ready shall read "1 working, 2 waiting, 1 ready to put in"
      And a queue with 3 finished and unread shall read "3 finished"
      And a task asked writing "Flexbox" in "Week 2: Layout" of "Web Development 2" shall read "Web Development 2 › Week 2: Layout › Flexbox"
      And a task asked on "Check and publish" in "Web Development 2" shall read "Web Development 2, Check and publish"
      And a waiting task with 2 ahead of it shall read "Waiting, 2 ahead of it"

  @stu-0400 @ears-event
  Rule: When writing for a page finishes while that page is open in an editor, the Studio shall put it into the editor as one change that Undo takes back.

    Scenario: The lecturer stays on the page
      Given Claude is chosen and allowed to read the course
      And Claude will write "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row."
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the queue has finished
      Then the markdown editor shall hold "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row.\n"
      And one Undo shall bring back the skeleton
      And the task shall say "Claude wrote into this page. Read it, then Save to keep it, or Undo to take it back. Nothing is saved yet."

  @stu-0401 @ears-event
  Rule: When writing for a page finishes while that page is not open, the Studio shall keep it ready and put it into the editor when the lecturer next opens that page, writing nothing to the course.

    Scenario: Back to the page later
      Given Claude is chosen and allowed to read the course
      And Claude will write "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row."
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the lecturer closes the editor and goes to "Week 3: Forms"
      And the queue has finished
      Then the task shall be ready to put in
      And the course shall be unchanged
      When the lecturer opens the page "topic-02/talk-01/talk.md" again
      Then the markdown editor shall hold "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row.\n"
      And one Undo shall bring back the skeleton
      And the course shall still be unchanged

    Scenario: Another page opens first
      Given Claude is chosen and allowed to read the course
      And Claude will write "# Flexbox\n\nFlexbox lays out a row."
      And the lecturer has the skeleton "# Flexbox" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the lecturer closes the editor and goes to "Week 3: Forms"
      And the queue has finished
      And the lecturer opens the page "topic-03/talk-01/talk.md" again
      Then the markdown editor shall hold "# Labels"
      And the task shall be ready to put in

  @stu-0402 @ears-event
  Rule: When the lecturer chooses Go there on a queued task, the Studio shall open the course, week or item and page it was asked from.

    Scenario: Go there from another course
      Given Claude is chosen and allowed to read the course
      And Claude takes its time
      And the lecturer has the skeleton "# Flexbox" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the lecturer opens another course
      And the lecturer chooses Go there on the task
      Then Studio shall have opened the course "/home/lecturer/web-dev"
      And Studio shall have shown "topic-02/talk-01"
      And Studio shall have opened "topic-02/talk-01/talk.md" in the markdown editor

  @stu-0403 @ears-unwanted
  Rule: If the words selected when the lecturer asked are no longer in the page once, then the Studio shall leave the page as it is, say why, and offer the writing to copy.

    Scenario: The selected paragraph was rewritten meanwhile
      Given Claude is chosen and allowed to read the course
      And Claude will write "Flexbox lays out a row, or a column."
      And the lecturer has the skeleton "# Flexbox\n\nFlexbox is a row." open in the markdown editor
      And the lecturer has selected "Flexbox is a row."
      When the lecturer asks the helper to write "Say more"
      And the lecturer closes the editor and goes to "Week 3: Forms"
      And the queue has finished
      And the lecturer opens the page again, now reading "# Flexbox\n\nFlexbox is one row."
      Then the markdown editor shall hold "# Flexbox\n\nFlexbox is one row."
      And the task shall say "The words you selected when you asked are no longer in the page as they were, so nothing went in and the page is as you left it. Copy the writing below, or ask again."
      And the task shall keep "Flexbox lays out a row, or a column." to copy

    Scenario: The selected paragraph is still there
      Given Claude is chosen and allowed to read the course
      And Claude will write "Flexbox lays out a row, or a column."
      And the lecturer has the skeleton "# Flexbox\n\nFlexbox is a row.\n\n## Try it" open in the markdown editor
      And the lecturer has selected "Flexbox is a row."
      When the lecturer asks the helper to write "Say more"
      And the lecturer closes the editor and goes to "Week 3: Forms"
      And the queue has finished
      And the lecturer opens the page "topic-02/talk-01/talk.md" again
      Then the markdown editor shall hold "# Flexbox\n\nFlexbox lays out a row, or a column.\n\n## Try it\n"

  @stu-0404 @ears-unwanted
  Rule: If the lecturer changed the page after asking for the whole page to be written, then the Studio shall say so beside Undo.

    Scenario: The lecturer kept typing while Claude wrote
      Given Claude is chosen and allowed to read the course
      And Claude takes its time
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the lecturer types "\n\n## Try it" at the end
      And Claude answers "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row."
      Then the markdown editor shall hold "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row.\n"
      And the task shall say "Claude wrote into this page. Read it, then Save to keep it, or Undo to take it back. Nothing is saved yet. You changed this page after asking; Undo brings back your version."
      And one Undo shall bring back "# Flexbox\n\n## Why rows\n\n## Try it"

  @stu-0405 @ears-event
  Rule: When the lecturer takes a waiting task out of the queue, the Studio shall not do it.

    Scenario: Changed my mind
      Given Claude is chosen and allowed to read the course
      And Claude takes its time
      When the lecturer asks the helper "First?"
      And the lecturer asks the helper "Second?"
      And the lecturer takes "Second?" out of the queue
      And Claude answers
      Then Claude shall have been asked 1 time
      And the queue shall hold "First?" done and "Second?" cancelled

  @stu-0406 @ears-unwanted
  Rule: If a queued task fails, then the Studio shall say why on that task and go on to the next.

    Scenario: Not allowed, then a question the guide answers
      Given Claude is chosen but not allowed to read the course
      And the lecturer has the skeleton "# Flexbox" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the lecturer asks the helper "How do I publish this?"
      And the queue has finished
      Then the queue shall hold "Fill in each heading" failed and "How do I publish this?" done
      And the first task shall say why Claude can't read this course
      And the markdown editor shall hold "# Flexbox"

    Scenario: Something unexpected goes wrong
      Given a companion that breaks on "Fill in each heading"
      And the lecturer has the skeleton "# Flexbox" open in the markdown editor
      When the lecturer asks the helper to write "Fill in each heading"
      And the lecturer asks the helper "How do I publish this?"
      And the queue has finished
      Then the queue shall hold "Fill in each heading" failed and "How do I publish this?" done
      And the first task shall say "Something went wrong with this one. Nothing changed. Ask again, or go on with the rest of the queue."

  @stu-0433 @ears-state
  Rule: While AI assistance is on, the Studio shall offer a Work queue button on every screen that opens the helper's queue in a side panel of its own beside the course.

    Scenario: The button in the bar at the top of every screen
      Then the bar at the top of every screen shall be given the queue only while the helper is shown
      And the side panel shall be part of the helper, so it is gone while AI assistance is off

    Scenario: Opening and closing the side panel
      Given Claude is chosen and allowed to read the course
      When the lecturer opens the work queue
      Then the work queue's side panel shall be open
      When the lecturer closes the work queue
      Then the work queue's side panel shall be closed

  @stu-0434 @ears-state
  Rule: While the work queue's side panel is closed, the Work queue button shall show how many tasks are working, waiting, ready to put in, or finished and not yet seen.

    Scenario: Two answers finish while the lecturer works elsewhere
      Given Claude is chosen and allowed to read the course
      And the lecturer has opened and closed the work queue
      When the lecturer asks the helper "First?", "Second?" and "Third?" one after another
      And the queue has finished
      Then 3 tasks shall be finished and not yet seen
      When the lecturer opens the work queue
      Then none shall be finished and not yet seen

  @stu-0435 @ears-event
  Rule: When the lecturer queues work for the first time since Studio opened, the Studio shall open the work queue's side panel.

    Scenario: The first request opens it, later ones leave it as the lecturer left it
      Given Claude is chosen and allowed to read the course
      When the lecturer asks the helper "First?"
      Then the work queue's side panel shall be open
      When the lecturer closes the work queue
      And the lecturer asks the helper "Second?"
      Then the work queue's side panel shall be closed

  @stu-0436 @ears-ubiquitous
  Rule: The work queue's side panel shall list the work going on, waiting or ready to put in first, in the order asked, then the finished work, newest first.

    Scenario: A mixed queue
      Then a queue of tasks 1 done, 2 working, 3 failed, 4 waiting and 5 ready shall list 2, 4, 5 and then 3, 1

  @stu-0437 @ears-ubiquitous
  Rule: The Studio shall send the assistant one request at a time, whichever button, helper or queue it came from, and have every other request wait its turn.

    Scenario: A suggestion asked while the helper is writing
      Given an assistant that takes its time
      When the helper asks it to write a page
      And a button asks it to suggest titles before it has finished
      Then the assistant shall be working on 1 request
      When the assistant finishes the page
      Then the assistant shall be working on the suggestion
      And both shall have their answers

    Scenario: A request that fails lets the next one go
      Given an assistant that takes its time
      When the helper asks it to write a page
      And a button asks it to suggest titles before it has finished
      And the page fails
      Then the assistant shall be working on the suggestion

    Scenario: Every assistant in the window goes through the one lane
      Then each course's assistant shall be made through the one lane
