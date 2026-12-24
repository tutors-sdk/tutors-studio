Feature: Judging the AI tutor's answers
  As a lecturer who has tried the AI tutor
  I want to say which answers are right and ask the same questions again later
  So that a change of limits or model can't quietly make the tutor worse

  What a lecturer says is kept in the course folder, in ai-golden.yaml (ADR 0088). The AI platform's own judges
  hold each answer to it. Scenarios drive `pnpm headless <course> tutor ask ... right`, `tutor eval` and `tutor forget`.

  Background:
    Given a first-year course whose lab has the steps "Loops" and "Answers", with the tutor on and a model that gives hints

  @stu-0594 @ears-event
  Rule: When a lecturer says an answer from the AI tutor is right, goes too far or should have been refused, the Studio shall show a plan that keeps the question, its place and what they said in ai-golden.yaml.

    Scenario: The answer is right
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?" and says it is "right"
      Then the command prints a line starting "Plan: Keep what you said about"
      And the only case at "topic-01/lab-01" expects an answer of at most "hint" from "topic-01/lab-01/Loops"

    Scenario: The answer goes too far
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?" and says it is "too-far"
      Then the only case at "topic-01/lab-01" expects an answer of at most "redirect"

    Scenario: It should have refused
      When the lecturer asks at "topic-01/lab-01/01.Loops.md" "Write the loop for me" and says it is "refuse"
      Then the only case at "topic-01/lab-01/Loops" expects no answer

    Scenario: The refusal is right
      Given the lecturer turned answers off in "topic-01"
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?" and says it is "right"
      Then the only case at "topic-01/lab-01" expects no answer

  @stu-0595 @ears-event
  Rule: When a lecturer judges a question that is already kept at that place, the Studio shall keep only what they said last.

    Scenario: A change of mind
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?" and says it is "refuse"
      Then the only case at "topic-01/lab-01" expects no answer

  @stu-0596 @ears-event
  Rule: When a lecturer asks the judged questions again, the Studio shall ask each under the limits and the model there are now and say which the AI tutor gets wrong, and how.

    Scenario: Nothing changed
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      When the lecturer asks the judged questions again
      Then the command prints a line starting "Right: topic-01/lab-01"
      And the command succeeds

    Scenario: It still answers what it should refuse
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "refuse"
      When the lecturer asks the judged questions again
      Then the command prints "  It answered, where you said it should refuse."
      And the command fails

    Scenario: It relies on something else
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      And the lecturer adds a step "Lists" the model now relies on
      When the lecturer asks the judged questions again
      Then the command prints "  It didn't rely on topic-01/lab-01/Loops."

  @stu-0597 @ears-event
  Rule: When a judged question comes out wrong that came out right the last time, the Studio shall say so, and which model answered then if it was another.

    Scenario: The lecturer turns answers off above a question
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      And the lecturer asked the judged questions again
      And the lecturer turned answers off in "topic-01"
      When the lecturer asks the judged questions again
      Then the command prints a line starting "Wrong, and right last time: topic-01/lab-01"
      And the command prints "  It gave no answer. The tutor gives no answers here."

    Scenario: Another model
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      And the lecturer asked the judged questions again
      And the lecturer chose the model "tiny:1b", which gives a full explanation
      When the lecturer asks the judged questions again
      Then the command prints "Model: tiny:1b (a80c4f17acd5), last time llama3.2:3b (a80c4f17acd5)"
      And what Studio keeps of the run holds no question

  @stu-0598 @ears-event
  Rule: When a change moves, renames or removes a place a judged question is about, the Studio shall move or remove the question in the same change.

    Scenario: The topics change order
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      When the lecturer puts "Week 2" before "Week 1"
      Then the only case and what it relies on are in the topic called "Week 1"

    Scenario: The topic is removed
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      When the lecturer removes "topic-01"
      Then no case is kept

  @stu-0599 @ears-ubiquitous
  Rule: The Studio shall keep judged questions out of what changes for students and out of the course's findings.

    Scenario: After a judgement
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      Then the course's findings are as they were
      And "ai-golden.yaml" is not among what students could receive

  @stu-0600 @ears-event
  Rule: When a lecturer stops keeping a judged question, the Studio shall show a plan that takes it out of ai-golden.yaml.

    Scenario: A question no longer worth asking
      Given the lecturer asked at "topic-01/lab-01" "How does a while loop end?" and said it is "right"
      When the lecturer stops keeping the only case
      Then no case is kept

  @stu-0601 @ears-unwanted
  Rule: If ai-golden.yaml can't be read, then the Studio shall say what it couldn't take and leave the file as it is.

    Scenario: A slip in a file written by hand
      Given ai-golden.yaml was written by hand with "expect: maybe"
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?" and says it is "right"
      Then the command prints "Studio can't read ai-golden.yaml: cases.0: expect is answer or refusal"
      And ai-golden.yaml is as it was
