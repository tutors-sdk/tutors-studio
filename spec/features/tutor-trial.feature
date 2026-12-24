Feature: Trying the AI tutor
  As a lecturer setting limits for an AI tutor
  I want to ask it what a student might, on my own course
  So that I see what it says and what it won't before any student meets it

  The tutor is the AI platform's own, run inside Studio over the course as Tutors builds it (ADR 0087). The
  model is the one chosen in Settings; scenarios put an Ollama and a Claude in memory in its place. Scenarios
  drive `pnpm headless <course> tutor ask`.

  Background:
    Given a first-year course whose lab "topic-01/lab-01" has the steps "Loops" and "Answers", with the tutor on and "Answers" a solution

  @stu-0586 @ears-event
  Rule: When a lecturer asks the AI tutor a question at a place in the course, the Studio shall show what the AI platform would answer a student there and what in the course it relied on.

    Scenario: A question about the lab
      Given the lecturer chose a model on this computer
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "Look at when the condition changes."
      And the command prints "From: Counting: Loops"

    Scenario: A question on one step
      Given the lecturer chose a model on this computer
      When the lecturer asks at "topic-01/lab-01/01.Loops.md" "How does a while loop end?"
      Then the command prints "From: Counting: Loops"

  @stu-0587 @ears-unwanted
  Rule: If the AI platform stops an answer, then the Studio shall say why and show none of it.

    Scenario: The model explains where only a hint is allowed
      Given a model on this computer that gives a full explanation
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "No answer. The model gave away more than you allow here, so the answer was stopped."
      And nothing printed holds "Look at when"

    Scenario: The model gives the solution away
      Given a model on this computer that recites the step "Answers"
      When the lecturer asks at "topic-01/lab-01" "What is the answer?"
      Then the command prints "No answer. The answer gave away part of a solution, so it was stopped."
      And nothing printed holds "total"

    Scenario: No answers in this topic
      Given the lecturer chose a model on this computer
      And the lecturer turned answers off in "topic-01"
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "No answer. The tutor gives no answers here."
      And the model was asked nothing

  @stu-0588 @ears-ubiquitous
  Rule: The Studio shall show with each reply from the AI tutor the limit that applied and the model that spoke.

    Scenario: A lab in a course for first years
      Given the lecturer chose a model on this computer
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "Limit: You approve each answer first; give a hint at most"
      And the command prints "Model: llama3.2:3b (a80c4f17acd5)"

    Scenario: Claude names no weights
      Given the lecturer chose Claude and allowed it to read the course
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "Model: claude-opus-5-5"

  @stu-0589 @ears-ubiquitous
  Rule: The Studio shall keep nothing a lecturer asks the AI tutor until they judge the answer, and write no file for asking but the build Tutors makes.

    Scenario: The course after a question
      Given the lecturer chose a model on this computer
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the course's files are as they were, but for "json"
      And nothing in the course holds "How does a while loop end?"

  @stu-0590 @ears-state
  Rule: While the model chosen in Settings is on this computer, the Studio shall send a question for the AI tutor to Ollama on this computer and nowhere else.

    Scenario: Every request
      Given the lecturer chose a model on this computer
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then every request went to Ollama on this computer, with no Origin

    Scenario: The solution isn't in what the model is sent
      Given the lecturer chose a model on this computer
      When the lecturer asks at "topic-01/lab-01" "What is the answer?"
      Then no request holds the text of the step "Answers"

  @stu-0591 @ears-unwanted
  Rule: If the lecturer has not allowed Claude to read the course, then the Studio shall send none of a question for the AI tutor and say where to allow it.

    Scenario: Claude chosen, course not allowed
      Given the lecturer chose Claude and hasn't allowed it to read the course
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "Claude can't read this course yet, so nothing was sent. Allow it on the Check and publish screen."
      And Claude was sent nothing

  @stu-0592 @ears-event
  Rule: When a lecturer asks the AI tutor a question after the course changed, the Studio shall have Tutors build the course first.

    Scenario: Two questions, a change, and a third
      Given the lecturer chose a model on this computer
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      And the lecturer asks at "topic-01/lab-01" "What is a for loop for?"
      Then Tutors built the course 1 time
      When the lecturer changes the step "Loops"
      And the lecturer asks again there "How does a while loop end?"
      Then Tutors built the course 2 times

  @stu-0593 @ears-unwanted
  Rule: If the AI tutor can't be asked, then the Studio shall say why in a sentence that tells the lecturer what to do.

    Scenario: No model chosen
      Given the lecturer chose no assistant
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "Choose an assistant in Settings to try the tutor. With a model on this computer, nothing leaves it."
      And Tutors built the course 0 times

    Scenario: Ollama isn't running
      Given the lecturer chose a model on this computer that isn't running
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "The model couldn't be reached. Check that it is running, then try again."

    Scenario: Claude refuses the key
      Given the lecturer chose Claude with a key it refuses
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "Claude refused the API key. Make a new one in the Claude Console under API keys and paste it in Settings."

    Scenario: Tutors can't build the course
      Given the lecturer chose a model on this computer
      And Tutors stops before the course is built
      When the lecturer asks at "topic-01/lab-01" "How does a while loop end?"
      Then the command prints "The Tutors generator stopped."
