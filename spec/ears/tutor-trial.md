# Trying the AI tutor

| Id       | Pattern    | Requirement                                                                                                                                                                         |
| -------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0586 | event      | When a lecturer asks the AI tutor a question at a place in the course, the Studio shall show what the AI platform would answer a student there and what in the course it relied on. |
| STU-0587 | unwanted   | If the AI platform stops an answer, then the Studio shall say why and show none of it.                                                                                              |
| STU-0588 | ubiquitous | The Studio shall show with each reply from the AI tutor the limit that applied and the model that spoke.                                                                            |
| STU-0589 | ubiquitous | The Studio shall keep nothing a lecturer asks the AI tutor, and write no file for it but the build Tutors makes.                                                                    |
| STU-0590 | state      | While the model chosen in Settings is on this computer, the Studio shall send a question for the AI tutor to Ollama on this computer and nowhere else.                              |
| STU-0591 | unwanted   | If the lecturer has not allowed Claude to read the course, then the Studio shall send none of a question for the AI tutor and say where to allow it.                                |
| STU-0592 | event      | When a lecturer asks the AI tutor a question after the course changed, the Studio shall have Tutors build the course first.                                                         |
| STU-0593 | unwanted   | If the AI tutor can't be asked, then the Studio shall say why in a sentence that tells the lecturer what to do.                                                                     |
