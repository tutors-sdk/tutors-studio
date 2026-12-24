Feature: What the AI tutor may do
  As a lecturer whose students may ask an AI tutor
  I want to set how much it may say in the course, a topic, a lab or a step
  So that it helps where I want help, and stays out of what I assess

  The limits live in the course folder, in ai.yaml at the root (ADR 0086). A rule can only allow less than what
  is above it. What they come to at one place is worked out by the AI platform's own code, the same that a
  server beside the reader runs. Scenarios drive `pnpm headless <course> tutor` and `tutor-limit`.

  Background:
    Given a course with "Week 1", which has the lab "topic-01/lab-01" with a step of answers, and "Week 2"

  @stu-0576 @ears-event
  Rule: When a lecturer chooses a level for the AI tutor, the Studio shall show a plan that writes the level and what happens to an answer to ai.yaml at the course root.

    Scenario: Turning the tutor on
      When the lecturer sets the tutor to "level=first-year|hints=reviewed"
      Then the command prints "Plan: Turn the AI tutor on for this course."
      And ai.yaml says the level "first-year" and the hints "reviewed"

    Scenario: A level the platform has no policy for
      When the lecturer sets the tutor to "level=kindergarten"
      Then the command prints a line starting "Studio doesn't know the level"
      And the course has no ai.yaml

  @stu-0577 @ears-event
  Rule: When a lecturer takes the AI tutor off a course, the Studio shall show a plan that moves ai.yaml to the course's bin.

    Scenario: Taking it off
      Given the tutor is on at "first-year" with hints "direct"
      When the lecturer sets the tutor to "off"
      Then the command prints "Plan: Take the AI tutor off this course."
      And the course has no ai.yaml
      And ".tutors-bin/ai.yaml" is in the bin

  @stu-0578 @ears-event
  Rule: When a lecturer narrows the AI tutor at a topic or an item, the Studio shall show a plan that writes one rule for that place to ai.yaml.

    Scenario: No answers in one topic
      Given the tutor is on at "first-year" with hints "direct"
      When the lecturer limits the tutor at "topic-02" with "hints=off"
      Then the command prints a line starting "Plan: Change what the AI tutor may do in"
      And the only rule is for "topic-02" with hints "off"

    Scenario: Taking the limit off again
      Given the tutor is on at "first-year" with hints "direct"
      And the lecturer limited the tutor at "topic-02" with "hints=off"
      When the lecturer limits the tutor at "topic-02" with "none"
      Then ai.yaml has no rules

    Scenario: A slip on the command line takes no limit away
      Given the tutor is on at "first-year" with hints "direct"
      And the lecturer limited the tutor at "topic-02" with "hints=off"
      When the lecturer limits the tutor at "topic-02" with "hints=of"
      Then the command prints a line starting "hints is off, reviewed, direct"
      And the only rule is for "topic-02" with hints "off"

    Scenario: A course with no tutor
      When the lecturer limits the tutor at "topic-02" with "hints=off"
      Then the command prints "Turn the tutor on for the course first, on the course's home page."
      And the course has no ai.yaml

  @stu-0579 @ears-unwanted
  Rule: If a lecturer asks for more from the AI tutor at a place than what is above it allows, then the Studio shall write nothing and say that something above already allows less.

    Scenario: Direct answers in a course where the lecturer approves each one
      Given the tutor is on at "first-year" with hints "reviewed"
      When the lecturer limits the tutor at "topic-01/lab-01" with "hints=direct"
      Then the command prints "Something above this place already allows the tutor less. Change that first."
      And ai.yaml has no rules

    Scenario: More depth than the level gives
      Given the tutor is on at "first-year" with hints "direct"
      When the lecturer limits the tutor at "topic-01" with "depth=explanation"
      Then the command prints "Something above this place already allows the tutor less. Change that first."
      And ai.yaml has no rules

  @stu-0580 @ears-event
  Rule: When a change to the AI tutor allows less than a rule further down, the Studio shall take the wider limit out of that rule in the same plan.

    Scenario: A topic is turned off above a lab with a rule of its own
      Given the tutor is on at "first-year" with hints "direct"
      And the lecturer limited the tutor at "topic-01/lab-01" with "hints=reviewed depth=redirect"
      When the lecturer limits the tutor at "topic-01" with "hints=off"
      Then the rule for "topic-01/lab-01" keeps the depth "redirect" and no hints
      And at "topic-01/lab-01" the tutor gives no answers, set at "topic-01"

  @stu-0581 @ears-event
  Rule: When a lecturer marks a lab step as holding a solution, the Studio shall show a plan that marks the step in ai.yaml by the name Tutors publishes it under.

    Scenario: The answers are in the second step
      Given the tutor is on at "first-year" with hints "direct"
      When the lecturer limits the tutor at "topic-01/lab-01" with "solutions=02.Answers.md"
      Then the only rule marks "topic-01/lab-01/Answers" as a solution

  @stu-0582 @ears-event
  Rule: When a lecturer asks what the AI tutor may do at a place, the Studio shall show the limit the AI platform works out there and the rules that set it.

    Scenario: A lab inside a topic with a limit
      Given the tutor is on at "final-year" with hints "direct"
      And the lecturer limited the tutor at "topic-01" with "depth=hint"
      When the lecturer asks what the tutor may do at "topic-01/lab-01"
      Then the command prints "topic-01/lab-01: Students see answers at once; give a hint at most (set at topic-01)"

    Scenario: A course with no tutor
      When the lecturer asks what the tutor may do at ""
      Then the command prints "This course has no AI tutor."

  @stu-0583 @ears-event
  Rule: When a change moves, renames or removes something the AI tutor's limits name, the Studio shall move or remove the limit in the same change.

    Scenario: The topics change order
      Given the tutor is on at "first-year" with hints "direct"
      And the lecturer limited the tutor at "topic-02" with "hints=off"
      When the lecturer puts "Week 2" before "Week 1"
      Then the topic called "Week 2" is the only one with the tutor off
      And putting the change back restores ai.yaml as it was

    Scenario: A topic is removed
      Given the tutor is on at "first-year" with hints "direct"
      And the lecturer limited the tutor at "topic-02" with "hints=off"
      When the lecturer removes "topic-02"
      Then ai.yaml has no rules

    Scenario: A solution step gets another name
      Given the tutor is on at "first-year" with hints "direct"
      And the lecturer limited the tutor at "topic-01/lab-01" with "solutions=02.Answers.md"
      When the lecturer renames the step "02.Answers.md" of "topic-01/lab-01" to "Worked example"
      Then the only rule marks the renamed step as a solution

  @stu-0584 @ears-ubiquitous
  Rule: The Studio shall keep the AI tutor's limits so that Tutors builds and checks the course as it would without them.

    Scenario: The rules read the course the same
      Given the tutor is on at "first-year" with hints "direct"
      And the lecturer limited the tutor at "topic-02" with "hints=off"
      Then the course's findings are the same as before the tutor

  @stu-0585 @ears-unwanted
  Rule: If the AI platform can't read ai.yaml, then the Studio shall say what it couldn't take and leave the file as it is.

    Scenario: A level spelled wrong by hand
      Given ai.yaml was written by hand with no hints
      When the lecturer sets the tutor to "level=first-year|hints=direct"
      Then the command prints a line starting "Studio can't read ai.yaml: hints"
      And ai.yaml is as it was
