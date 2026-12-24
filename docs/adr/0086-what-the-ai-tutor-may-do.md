# 0086. What the AI tutor may do, kept with the course and worked out by the platform

**Status:** Accepted
**Date:** 2026-12-24
**Builds on:** [0003](0003-one-rule-set-from-the-mono-repo.md), [0004](0004-plan-then-apply.md), [0048](0048-learning-outcomes-in-the-course-folder.md)

## Context

tutors-sdk/tutors-ai-platform is a tutor for students: it answers from the course, within limits a lecturer sets, and refuses otherwise. A course states those limits in an `ai.yaml` at its root, and a course without one gets no tutor. Leigh asked on 24 December 2026 for Studio's part of that design. Studio's own assistant (ADR 0005) helps a lecturer build a course and is a different thing: it stays as it is.

## Decision

- **Studio writes `ai.yaml`; the platform says what it means.** A new driven port, `TutorLimitsPort`, reads the file and gives the limit at one place. Its one adapter, `tutor/platform`, is `@tutors-ai/contract` and `resolveBound` from `@tutors-ai/core`, the code the service beside the reader runs, so Studio can't show a limit students won't get. It asks no model and sends nothing.
- **A lecturer sets less, never more.** Each place offers only what the place above allows. A change higher up takes a wider limit out of the rules below it, in the same plan, because the platform refuses a course whose rules widen.
- **A limit follows what it was set on.** Rules name published paths, and Studio renames folders whenever topics are put in order. `apply` therefore ends any accepted plan that moves, renames or bins a named place with one more write, to `ai.yaml`. It is part of the same change, so undoing the change undoes it. Without this, an exam topic with no AI answers would lose that limit by being moved.
- **Solutions are marked by step.** The platform never gives a marked step to the model, and checks answers against it.
- **The platform's packages are carried as the files npm will hold**, in `vendor/tutors-ai`, until they are published. They are never edited here.
- **An `ai.yaml` that can't be read is left alone**, with the platform's own reason. The wording of rules about the file belongs to `@tutors/course-rules` (ADR 0003), which has none yet.

## Consequences

- Students see nothing yet. `tutors build` doesn't publish `ai.yaml`, and the reader has no tutor; both are changes to tutors-mono-repo. The panel says so.
- Comments in a hand-written `ai.yaml` go when Studio writes it, as they do for outcomes.yaml.

## Specified by

STU-0576 to STU-0585 (`spec/features/tutor-limits.feature`).
