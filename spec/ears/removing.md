# Removing anything from a course

Every part of a course the lecturer sees in Studio can be removed: a week, a unit, an item, a folder Tutors leaves out or doesn't know, a page, a file, a card's picture. Each removal is a plan shown first, and what it takes away goes to the course's bin (ADR 0032), where Changes can put it back. Lab steps, quiz questions and answers, outcomes, release dates and library picks have their own Remove beside them (STU-0123, the quiz designer, STU-0187, STU-0197, the library).

| Id       | Pattern    | Requirement                                                                                                                                                                       |
| -------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0366 | ubiquitous | The Studio shall offer Remove to the bin for every week, unit, item and folder the course map shows, other than the course itself and the bin.                                    |
| STU-0367 | event      | When a lecturer removes a folder Tutors leaves out or doesn't know, the Studio shall show a plan that moves it, with everything in it, into the course's bin and deletes nothing. |
| STU-0368 | ubiquitous | The Studio shall list the pages and the other files directly in the folder on screen, each with Remove.                                                                           |
| STU-0369 | event      | When a lecturer removes a page or a file, the Studio shall show a plan that moves only that file into the course's bin and deletes nothing.                                       |
| STU-0370 | event      | When a lecturer asks for the usual icon on a card, the Studio shall show a plan that moves the card's picture to the bin and takes any icon out of the card's settings.           |
| STU-0371 | unwanted   | If a lecturer asks for the usual icon on a card that already shows it, then the Studio shall change nothing and say there is no picture to remove.                                |
