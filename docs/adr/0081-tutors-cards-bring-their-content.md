# 0081. Tutors cards bring their content

**Status:** Accepted
**Date:** 2026-12-03
**Builds on:** [0070](0070-borrowing-into-a-course.md), [0080](0080-tutors-cards-from-the-catalogue.md)
**Amends:** [0080](0080-tutors-cards-from-the-catalogue.md): a card is copied into a course, no longer added as a link

## Context

ADR 0080 added a Tutors card to a topic as a link to its page on tutors.dev. Leigh (2026-12-03): "The insert is now a weblink to the course, this is NOT what I wanted I want the content locally so it gets integrated into the new course, so for each card studio needs to come packaged with the content and thus make it available". And on Your library: "For cards lets use the left hand panel to show what has been picked for the course and where it is going this is better UX". Licences are still set aside.

A course's `tutors.json` holds its writing: each learning object's markdown body and front matter, each lab's steps, each web link's address and each video's ids. Its pictures, PDFs and archives are files on the course's site, at the paths they had in its folder. The release harness measured every catalogue course on 2026-12-03: 29.8 GB in 67,000 files, of which PDFs are 17.6 GB, pictures 7.7 GB and archives 2.5 GB, while all the courses' `tutors.json` together are about 98 MB. Many courses are copies of each other.

## Decision

- **The harness turns a course back into source.** `harness course source` (tutors-release-harness 1.66.0) writes the folder a lecturer writes from a captured course: `course.md`, each topic's `topic.md`, each talk's `talk.md` (or `talk.marp`), each lab's numbered steps, notes, `weburl`, `githubid` and `videoid`, beside the captured pictures and PDFs. The weekly harvest writes the same for each course as `tutors-card-content/1`, `content/<id>.json` on the cards branch: the writing by path, the paths of the course's other files, and the site they are served from.
- **Studio carries the writing and downloads the files on Add** (STU-0517). `pnpm bundle cards` carries each course's content file beside the cards (`src/adapters/tutors-content/bundled/content`), and the cards bot carries them with each harvest. The window reads a course's file from inside the app only when one of its cards is added. A card's pictures, PDFs and archives are downloaded from its course's site at that moment, through the Tauri HTTP client, whose capability now also allows `https://*.netlify.app/*`, where the catalogue's courses are published. The 30 GB of files are not carried: an installer that size can't be shipped or updated.
- **A card is copied as a library pick is** (STU-0516). A new port, `TutorsContentPort` (`writing(course)`, `download(url)`), with bundled, Node folder and in-memory adapters. The use case turns a card into the files it copies, then plans the copy with the same plan as a library pick (ADR 0070) over those files: a topic's talks, labs and notes join the topic, a talk, lab or note goes in under the next free number of its kind, and a lab step becomes a lab of its own holding that step and only the pictures and files it names. The course gets its own copy, recorded in `.tutors/sources.json`, and Borrowed material says which Tutors course it came from. A whole course is too big for one card: Studio says to pick its topics, talks or labs (STU-0519), and Your library offers no Pick on a course card.
- **A file that can't be downloaded is named** (STU-0518). The card goes in without it, and Studio names each file left out, so the lecturer can find it or replace it.
- **Credentials are put out on the way in** (STU-0602, added 2026-12-24). Some lab pages print an AWS key, or a database address with its password. `pnpm bundle cards` puts a placeholder there, so Studio neither publishes them again nor copies them into another course. It puts nothing right at the source: the course's own site still shows them until its lecturer changes the page.
- **Picks gather on the left** (STU-0513 to STU-0515). With a course open, Your library shows the cards picked for it in a panel on the left, under the topic each is going to, each with a choice of the course's topics and Remove. Pick on a card puts it there under the first topic and takes it out again; nothing is written until **Add N cards to the course**, which copies each in the course's order, saves each at once as Add to this week does, and says how many went into each topic. A card that can't be added stays picked and stops the run, with what was added before it said. On a topic's page, **Add to this topic** copies at once (STU-0516).
- **Retired:** STU-0502, STU-0503, STU-0507 and STU-0512, the link behaviour.

## Consequences

- Studio carries the writing of all 351 courses on 2026-12-03: 56 MB in 351 files (12 MB compressed), each loaded only when one of its cards is added.
- Adding a card needs the network for its pictures and PDFs; offline, its writing still goes in and each file left out is named.
- A copied card is the lecturer's to change. It no longer follows the original; Borrowed material keeps the credit.
- Licences remain for later (ADR 0080). The harvest still records any licence a course names.
