# 0080. Tutors cards from the catalogue

**Status:** Accepted
**Date:** 2026-12-03
**Builds on:** ADRs 0002, 0061, 0063, 0070
**Part of:** the content registry ("Tutors Studio: a content registry"), a read-only registry of what is already published

## Context

Leigh (2026-12-03): "https://catalogue.tutors.dev/ has a huge volume of tutors courses can we look at harvesting them to create cards and create a registry concept for studio so that we can have cards to utilise in courses. Tutors harness has a reverse engineering script capability."

The catalogue lists the published Tutors courses students visit most. Each course's `tutors.json` is public, and the release harness already reads it the way the reader does (`harness course capture`). Almost no Tutors course names a licence, and the reference course repositories have none, so Studio took only the shape and titles of those (ADR 0041). The registry's own rule is that what is shared carries an SPDX licence (ADR 0063).

## Decision

- **The harness harvests, Studio reads.** `harness course harvest` (tutors-release-harness 1.64.0) reads the catalogue page in Chromium and each listed course's `tutors.json`, and nothing else of a course. It writes `tutors-card-catalogue/1`: a card per course and per topic, with a title, a one-line summary, an icon or the address of a picture on the course's own site, and the tutors.dev link. Private courses and previews are left out. Its weekly workflow publishes the file on the harness's `cards` branch, at `TUTORS_CARDS_URL`.
- **A new port, `TutorsCardsPort`** (`read()`: the file's text), with three adapters: `tutors-cards/http` (the platform's `fetch`, in the window and in Node), `tutors-cards/node` (a file, for `headless cards --from`) and `tutors-cards/memory` (the browser preview's sample and the tests). No SDK.
- **A registry in Studio.** **Your library** shows the Tutors cards as a registry of their own, beside the lecturer's library folders: cards with a picture or initials, title, summary and course, the most visited courses first, searchable by name (STU-0506). With a course open, each card offers its topics and **Add** puts it into the one chosen (STU-0507).
- **A card becomes a link.** On a topic, **Add a card from Tutors** searches the cards by name (STU-0500, STU-0501), and **Add to this topic** adds a web item whose card page holds the card's icon, title and summary, crediting its course, and whose `weburl` is the card's tutors.dev page. It is saved at once, as Add to this week is (STU-0460), and Changes can take it out (STU-0502).
- **Link only; licences later** (STU-0503). Studio copies the card's words and address and nothing else: no picture, no writing past the summary, no material. A picture is shown from the course's own site, so the window's CSP allows `img-src https:`; `connect-src` allows `raw.githubusercontent.com`. Leigh (2026-12-03): "license we ignore for now and handle later." The harvest still records any licence a course names, for when it is handled.
- **Unreachable is said** (STU-0504), and the next press reads again; an unreadable file is refused with the reason (STU-0505). The harvest is read once per run of Studio.

## Consequences

- The cards are as fresh as the last weekly harvest. A course that leaves the catalogue keeps its links in courses that added them; the link still opens the course while it is published.
- The harvest depends on the catalogue page reading its rows from `tutors-connect-courses`. When the catalogue moves off Supabase, the harvest falls back to the cards the page draws, and the harness says how many it found.
- Topic cards link to a topic inside someone else's course. Students who open one leave this course for that one, as with any web link.
