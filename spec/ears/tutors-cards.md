# Tutors cards

The courses on catalogue.tutors.dev and their topics, harvested as cards by the release harness, added to a topic as a link (ADR 0080). Studio copies a card's words and address and nothing else; licences are left for later (Leigh, 2026-12-03).

| Id       | Pattern    | Requirement                                                                                                                                                                                                                     |
| -------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0500 | state      | While a topic of an open course is shown, the Studio shall offer Add a card from Tutors on the topic, which searches the course and topic cards harvested from the Tutors catalogue by name.                                    |
| STU-0501 | event      | When the lecturer types words into the Tutors card search, the Studio shall list the course and topic cards whose title or course has a word starting with each word typed, titles that start with the words first, at most 25. |
| STU-0502 | event      | When the lecturer presses Add to this topic on a Tutors card, the Studio shall add a link to that topic whose card has the card's title and summary and whose address is the card's page on Tutors, and save it at once.        |
| STU-0503 | ubiquitous | The Studio shall copy nothing of a Tutors card's course into a lecturer's course but the card's title, summary, icon and address.                                                                                               |
| STU-0504 | unwanted   | If the Studio can't reach the Tutors cards, then the Studio shall say so where the cards are searched, add nothing, and read them again when the lecturer tries again.                                                          |
| STU-0505 | unwanted   | If the Tutors cards file is not a card catalogue, then the Studio shall say it can't read it and show no cards.                                                                                                                 |
| STU-0506 | state      | While Your library is shown, the Studio shall show the Tutors cards as a registry of its own, each card with its picture or initials, title, summary and course, the most visited courses first, searchable by name.            |
| STU-0507 | event      | When the lecturer adds a Tutors card from Your library with a course open, the Studio shall add it as a link to the topic of that course they chose for it, the first topic unless they chose another, and save it at once.     |
