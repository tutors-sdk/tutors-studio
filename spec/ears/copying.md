# Added files are copies

Whatever a lecturer adds to a course from somewhere else (a file from their computer, a picture, a folder of material, a My files drag, a library pick) arrives as a copy written into the course folder. Studio only ever reads the original. So removing it later (STU-0366 to STU-0371) moves the course's copy to the bin and never the lecturer's own file. A course folder can hold links the lecturer made by hand; Studio never changes anything through one (ADR 0073).

| Id       | Pattern    | Requirement                                                                                                                                                                               |
| -------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0373 | ubiquitous | The Studio shall add a file from the lecturer's computer, a library or a folder of material by writing a copy of it into the course folder, leaving the original where it was, unchanged. |
| STU-0374 | event      | When a lecturer removes something Studio added, the Studio shall move only the course's copy to the bin and leave the original unchanged.                                                 |
| STU-0375 | unwanted   | If a change would write, move or remove a file inside a folder that is a link to somewhere else, then the Studio shall refuse it, change nothing and name the linked folder.              |
| STU-0376 | event      | When the Studio writes a file in the course where a link to another file stands, the Studio shall replace the link with its own file and leave the file the link pointed at unchanged.    |
