Feature: An assistant that sees the screen, and writes into the page I have open
  As a lecturer writing a page of my course
  I want the assistant to know where I am and what the page says, and to put its writing in my page
  So that I can sketch a skeleton, ask for it to be filled in, and keep or undo what it wrote before anything is saved

  @stu-0387 @ears-event
  Rule: When the lecturer asks the companion a question in an open course, the Studio shall send the assistant the course's title and the week and item on screen with it.

    Scenario: Asking from a talk in week 2
      Given Claude is chosen and allowed to read the course
      And the lecturer is on "Flexbox" in "Week 2: Layout" of "Web Development 2"
      When the lecturer asks "What should students read first?"
      Then Claude shall have been sent "Course: Web Development 2"
      And Claude shall have been sent "In the course: Week 2: Layout > Flexbox"

    Scenario: The trail from the course map
      Then the trail to "topic-02/unit-1/talk-01" shall be "Week 2: Layout", "Grids", "Flexbox"
      And the trail to the course home shall be empty

  @stu-0388 @ears-state
  Rule: While a page is open in an editor, the companion shall send the assistant that page's words as they stand, unsaved words included.

    Scenario: A skeleton not yet saved
      Given Claude is chosen and allowed to read the course
      And the lecturer has a page open with "# Flexbox\n\n## Why rows\n\n## Try it" typed but not saved
      When the lecturer asks "Is this a sensible order?"
      Then Claude shall have been sent "## Why rows"
      And Claude shall have been sent "The page open in the editor: Flexbox"

    Scenario: No page open, no page sent
      Given Claude is chosen and allowed to read the course
      When the lecturer asks "What should students read first?"
      Then Claude shall not have been sent "The page open in the editor"

  @stu-0389 @ears-event
  Rule: When the lecturer asks the companion to write into the page open in an editor, the Studio shall put the assistant's words into the editor as one change that Undo takes back, and write nothing to the course.

    Scenario: A skeleton filled in, in the plain editor
      Given Claude is chosen and allowed to read the course
      And Claude will write "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row.\n\n## Try it\n\nMake three boxes."
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows\n\n## Try it" open in the plain editor
      When the lecturer asks the companion to write "Fill in each heading"
      Then the plain editor shall hold "Flexbox lays out a row."
      And one Undo shall bring back the skeleton
      And the course shall be unchanged

    Scenario: A skeleton filled in, in the markdown editor, its settings kept
      Given Claude is chosen and allowed to read the course
      And Claude will write "```markdown\n# Flexbox\n\n## Why rows\n\nFlexbox lays out a row.\n```"
      And the lecturer has the page "---\ntitle: Flexbox\n---\n# Flexbox\n\n## Why rows\n" open in the markdown editor
      When the lecturer asks the companion to write "Fill in each heading"
      Then the markdown editor shall hold "---\ntitle: Flexbox\n---\n# Flexbox\n\n## Why rows\n\nFlexbox lays out a row.\n"
      And one Undo shall bring back the page
      And the course shall be unchanged

  @stu-0390 @ears-event
  Rule: When the lecturer has words selected as they ask the companion to write, the Studio shall put the assistant's words in place of those words only.

    Scenario: One paragraph rewritten in the markdown editor
      Given Claude is chosen and allowed to read the course
      And Claude will write "Flexbox places boxes in a row."
      And the lecturer has the page "# Flexbox\n\nflex does rows\n\n## Try it\n" open in the markdown editor
      And the lecturer has selected "flex does rows"
      When the lecturer asks the companion to write "Say this properly"
      Then Claude shall have been sent "only the Markdown that replaces the selected words"
      And the markdown editor shall hold "# Flexbox\n\nFlexbox places boxes in a row.\n\n## Try it\n"

    Scenario: One paragraph rewritten in the plain editor
      Given Claude is chosen and allowed to read the course
      And Claude will write "Flexbox places boxes in a row."
      And the lecturer has the skeleton "# Flexbox\n\nflex does rows\n\n## Try it" open in the plain editor
      And the lecturer has selected "flex does rows"
      When the lecturer asks the companion to write "Say this properly"
      Then the plain editor shall hold "Flexbox places boxes in a row."
      And the plain editor shall hold "## Try it"
      And the plain editor shall not hold "flex does rows"

  @stu-0391 @ears-unwanted
  Rule: If the assistant cannot write or gives nothing to write, then the Studio shall leave the page as it was and say why.

    Scenario: Not allowed to read this course
      Given Claude is chosen but not allowed to read the course
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the plain editor
      When the lecturer asks the companion to write "Fill in each heading"
      Then the companion shall say "Claude can't read this course yet, so nothing was sent. Allow it on the Check and publish screen."
      And the plain editor shall hold "## Why rows"
      And Claude shall have been sent nothing

    Scenario: An empty answer
      Given Claude is chosen and allowed to read the course
      And Claude will write ""
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the plain editor
      When the lecturer asks the companion to write "Fill in each heading"
      Then the companion shall say "The assistant gave nothing to put in the page, so it is as you left it."

  @stu-0392 @ears-state
  Rule: While no assistant is chosen, the companion shall offer no writing into a page and say where to choose one.

    Scenario: No assistant
      Given no assistant is chosen
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the plain editor
      When the lecturer asks the companion to write "Fill in each heading"
      Then the companion shall say "Writing into a page needs an assistant. Turn on Advanced mode and choose one in Settings, under Assistant."
      And the plain editor shall hold "## Why rows"

  @stu-0393 @ears-unwanted
  Rule: If the assistant's page leaves out a heading the lecturer wrote, then the Studio shall name that heading beside Undo.

    Scenario: A heading dropped
      Given Claude is chosen and allowed to read the course
      And Claude will write "# Flexbox\n\n## Why rows\n\nFlexbox lays out a row."
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows\n\n## Try it" open in the plain editor
      When the lecturer asks the companion to write "Fill in each heading"
      Then the editor shall say "Claude wrote into this page. It left out your heading “Try it”. Read it, then Save to keep it, or Undo to take it back. Nothing is saved yet."

  @stu-0394 @ears-ubiquitous
  Rule: The Studio shall tell the assistant to keep the lecturer's headings, sentences, code and links when it writes a whole page.

    Scenario: What every assistant is told
      Given Claude is chosen and allowed to read the course
      And Claude will write "# Flexbox"
      And the lecturer has the skeleton "# Flexbox\n\n## Why rows" open in the plain editor
      When the lecturer asks the companion to write "Fill in each heading"
      Then Claude shall have been told "keep every heading the lecturer wrote"
      And Claude shall have been told "code blocks, pictures and links exactly as written"
      And Claude shall have been sent "Answer with: the whole page"
