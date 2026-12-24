# 0087. Trying the AI tutor, with the platform's own tutor inside Studio

**Status:** Accepted
**Date:** 2026-12-24
**Builds on:** [0005](0005-assistant-port-model-agnostic.md), [0006](0006-remote-assistants-per-course-opt-in.md), [0028](0028-ollama-for-a-model-on-this-computer.md), [0086](0086-what-the-ai-tutor-may-do.md)

## Context

A lecturer who sets limits for an AI tutor needs to see what they do before a student meets them. A description of the limits isn't enough, and a rebuilt imitation of the tutor inside Studio would drift from the real one.

## Decision

- **A new driven port, `TutorPort`**, asks the tutor a question at one place. It is not `AssistantPort`: that one helps a lecturer build a course, this one speaks to a student under a limit.
- **The embedded adapter runs the platform's core inside Studio**, with the platform's own reader of `tutors.json` and its own checks on every answer. What Studio shows about limits and refusals is therefore exact. The wording of an answer is only as good as the model, so the model's name and digest are always shown.
- **The tutor reads the course as Tutors builds it**, into `json/`, which is generated output and never the lecturer's files (ADR 0019). Studio builds again only when the course has changed. `tutors build` doesn't publish `ai.yaml` yet, so the adapter hands the platform the policy that will be published.
- **The model is the one chosen in Settings**, with the same key, the same permission per course and the same single lane as the assistant. Ollama goes through the platform's adapter with Tauri's HTTP client and no Origin. Claude has an adapter here, because the platform itself runs only open-weight models. It uses the platform's prompt, so only the model differs. Both pass the platform's contract kit for a model.
- **Claude has no digest of weights to show**, so Studio shows only its name.
- **Nothing is kept.** The platform records evidence about students; what a lecturer tries is not that, so the stores behind the embedded tutor hold nothing.
- **With no model, Studio is as it was**: the `none` adapter says how to choose one.

## Consequences

- Trying the tutor needs a course on disk. The browser preview doesn't offer it.
- Three more platform packages are carried in `vendor/tutors-ai`: two that ship, and the contract kits for tests.
- Asking an institution's own AI service through the same port can follow, once that service can sign a lecturer in.

## Specified by

STU-0586 to STU-0593 (`spec/features/tutor-trial.feature`).
