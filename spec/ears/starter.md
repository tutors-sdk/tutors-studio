# Starting a course in the wizard

A new lecturer's first way to make a course (ADR 0079), modelled on tutors-sdk's tutors-starter. The wizard asks for the course, then its topics, then what is in each topic, and shows it all as the cards Tutors will show before anything is made. Topics sit at the top level of the course, with no weeks or units. Each topic starts with the three things a lecturer needs first: slides as a PDF, a lab sheet as a PDF, and a link. Every card can show a picture or an icon from the start. Advanced mode keeps today's New course, and both reach each other.

| Id       | Pattern    | Requirement                                                                                                                                                                             |
| -------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0478 | state      | While the lecturer is not in Advanced mode, the Studio shall open New course on the starter wizard, with a way to the other ways of starting a course.                                  |
| STU-0479 | event      | When the lecturer creates a course in the starter wizard, the Studio shall make each topic a folder at the top level of the course, titled as its card, with no weeks or units.         |
| STU-0480 | event      | When the lecturer gives a card a picture in the starter wizard, the Studio shall copy the picture into that card's folder, so Tutors shows it on the card.                              |
| STU-0481 | event      | When the lecturer gives a card an icon in the starter wizard, the Studio shall write the icon's Iconify name into that card's settings and leave no picture beside it.                  |
| STU-0482 | event      | When the lecturer adds slides with a PDF to a topic in the starter wizard, the Studio shall make a talk in that topic holding that one PDF.                                             |
| STU-0483 | ubiquitous | The Studio shall offer the starter wizard's icons as pictures that can be searched by word, drawn without a network.                                                                    |
| STU-0484 | event      | When the lecturer adds a lab sheet with a PDF to a topic in the starter wizard, the Studio shall make a tutorial in that topic holding that one PDF, which Tutors opens as the lab.     |
| STU-0485 | event      | When the lecturer adds a link to a topic in the starter wizard, the Studio shall make a web link in that topic that opens the web address given.                                        |
| STU-0486 | unwanted   | If the lecturer gives slides or a lab sheet a file that is not a PDF, or a card a file that is not a picture, then the Studio shall refuse the file and say what to choose instead.     |
| STU-0487 | unwanted   | If a topic or a card has no title, or a link has no web address, then the Studio shall name what to fill in instead of creating the course.                                             |
| STU-0488 | ubiquitous | The Studio shall show every card in the starter wizard with its picture, its icon, or the usual icon for its kind, as Tutors shows it.                                                  |
| STU-0489 | ubiquitous | The Studio shall make a starter course that checks with no errors once each set of slides has its PDF.                                                                                  |
| STU-0490 | ubiquitous | The Studio shall speak of topics, never weeks, in the starter wizard.                                                                                                                   |
| STU-0491 | ubiquitous | The Studio shall call a topic a topic, never a week, wherever it names one to the lecturer outside dates and calendars.                                                                 |
| STU-0522 | event      | When the lecturer gives a card in a topic a line about it in the starter wizard, the Studio shall write the line under the card's title on its page, where Tutors shows it on the card. |
