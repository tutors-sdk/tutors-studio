# 0088. Judging the AI tutor's answers, kept with the course

**Status:** Accepted
**Date:** 2026-12-24
**Builds on:** [0004](0004-plan-then-apply.md), [0086](0086-what-the-ai-tutor-may-do.md), [0087](0087-trying-the-ai-tutor.md)

## Context

Trying the tutor shows one answer once. A new model, a changed prompt or a changed limit can make a course's tutor worse without anyone asking the same question again. Only the lecturer can say what a good answer is.

## Decision

- **A verdict becomes a case.** After a reply the lecturer says it is right, goes too far, or should have been refused. Studio plans a write to `ai-golden.yaml` at the course root: the place, the question, and what is expected. For a right answer that is the depth it had and the pages it relied on. For one that goes too far it is one depth less.
- **The answer's words are never kept.** Two good answers seldom share their wording, so comparing it would fail for no reason.
- **The platform's judges decide**, through `TutorPort.judge`: `judgeBound` and `judgeCitation` from `@tutors-ai/core`, which its own evaluation runs. How long a laptop takes says nothing about the tutor, so time isn't judged.
- **A case names a place, and follows it** when a plan moves it, as limits do. A question is kept once at a place, with the last verdict.
- **Studio remembers only which cases came out right**, under a key made from the place and question, with the model's name. That is enough to say what is newly wrong. It is in Studio's settings, not in the course.
- **`ai-golden.yaml` is the lecturer's**: Tutors publishes nothing of it, and it doesn't count as a change since the last publish.

## Consequences

- Cases a lecturer keeps are the start of the golden sets the platform's release needs. Taking them from a course into the platform is a person's step.
- `tutor eval` on the command line exits 1 when a case comes out wrong, so a course's own checks can run it where there is a model. It keeps no last run, so it doesn't say what is new.

## Specified by

STU-0594 to STU-0601 (`spec/features/tutor-cases.feature`).
