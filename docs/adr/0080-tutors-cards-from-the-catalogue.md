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
- **Studio carries the cards** (STU-0508, STU-0509). Leigh (2026-12-03): "I need those cards bundled in studio". The harvest is committed at `src/adapters/tutors-cards/bundled/catalogue-cards.json` and built into Studio as a chunk of its own, loaded the first time cards are wanted, so a lecturer searches and adds cards with no network, and the cards in a release are the ones it was tested with. `pnpm bundle cards [file or URL]` writes a newer harvest over it, once it reads as a card catalogue with courses in it. The cards bot (`.github/workflows/cards-bot.yml`, Mondays after the harvest) runs it and opens a pull request when the harvest changed, as the manifest bot does for Tutors releases (ADR 0055); the next Studio release carries what is merged.
- **Cards at every size** (STU-0510 to STU-0512). Leigh (2026-12-03), on 349 course cards and 2,695 topic cards: "2695 topic cards means thousands more, it want Granularity here to be a feature of this approach". From harness 1.65.0 each topic card holds `items`, every talk, lab, note, tutorial, notebook, quiz, whiteboard, panel talk and video with a page of its own on tutors.dev, and each lab its `steps`. A card is one of four sizes: a course, a topic, an item or a lab step. Both places cards are searched offer **Card size** (any size, or one of the four), the search ranks bigger cards first among those named alike, and each card says what it is and where it comes from ("Lab step in Joins in practice, Introduction to Databases"). Any size goes into a topic the same way: a link to its own page on Tutors, crediting the topic or lab and course it comes from. A harvest from before 1.65.0 still reads, with no items.
- **A new port, `TutorsCardsPort`** (`read()`: the file's text), with four adapters: `tutors-cards/bundled` (the harvest Studio carries: the window, the browser preview and `headless cards`), `tutors-cards/http` (Node's `fetch`, for `headless cards --from <address>`), `tutors-cards/node` (a file, for `headless cards --from <file>`) and `tutors-cards/memory` (the tests' sample). No SDK.
- **A registry in Studio.** **Your library** shows the Tutors cards as a registry of their own, beside the lecturer's library folders: cards with a picture or initials, title, summary and course, the most visited courses first, searchable by name (STU-0506). With a course open, each card offers its topics and **Add** puts it into the one chosen (STU-0507).
- **A card becomes a link.** On a topic, **Add a card from Tutors** searches the cards by name (STU-0500, STU-0501), and **Add to this topic** adds a web item whose card page holds the card's icon, title and summary, crediting its course, and whose `weburl` is the card's tutors.dev page. It is saved at once, as Add to this week is (STU-0460), and Changes can take it out (STU-0502).
- **Link only; licences later** (STU-0503). Studio copies the card's words and address and nothing else: no picture, no writing past the summary, no material. A picture is shown from the course's own site, so the window's CSP allows `img-src https:`. The window fetches no cards, so `connect-src` is unchanged. Leigh (2026-12-03): "license we ignore for now and handle later." The harvest still records any licence a course names, for when it is handled.
- **Unreadable is said** (STU-0504), and the next press reads again; a file that isn't a card catalogue is refused with the reason (STU-0505). The cards are read once per run of Studio.

## Consequences

- The cards are as fresh as the Studio release: a harvest reaches lecturers when its cards bot pull request is merged and Studio is released. The bundled file is about 1.4 MB (180 kB compressed), loaded only when cards are first shown. A course that leaves the catalogue keeps its links in courses that added them; the link still opens the course while it is published.
- The harvest depends on the catalogue page reading its rows from `tutors-connect-courses`. When the catalogue moves off Supabase, the harvest falls back to the cards the page draws, and the harness says how many it found.
- Topic cards link to a topic inside someone else's course. Students who open one leave this course for that one, as with any web link.
