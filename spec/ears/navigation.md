# Getting around

Back and Home wherever the lecturer is, in Studio and in its Tutors window, so no screen is a dead end.

| Id       | Pattern    | Requirement                                                                                                                                                                                                     |
| -------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0325 | ubiquitous | The Studio shall show Back, which closes the screen on top as its own Close would, and Home, which returns to the start screen, on every screen.                                                                |
| STU-0326 | ubiquitous | The Studio's Tutors window shall show Back, one page back, and Home, the Tutors reader's home page, on every page.                                                                                              |
| STU-0335 | ubiquitous | The Studio shall offer Your library on every screen.                                                                                                                                                            |
| STU-0336 | event      | When the lecturer closes the Studio's own window, the Studio shall quit, closing the Tutors window and stopping every course server and reader it started.                                                      |
| STU-0444 | unwanted   | If the Studio ends without quitting, through a crash, a force quit or an interrupt, then the Studio shall still stop the copy of Tutors it started and everything that copy started, on every operating system. |
