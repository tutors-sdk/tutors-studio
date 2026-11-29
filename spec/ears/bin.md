# The bin: out of git, and emptied only when asked

What a lecturer removes goes to `.tutors-bin/` in the course folder (ADR 0032), where Changes can put it back. Studio leaves the bin out of git as well as out of publishing, so a removed file never reaches the course's repository, and a lecturer can empty it from Changes. Emptying the bin is the one change Studio can't put back, so it is a plan of its own, shown with that warning first (ADR 0074).

| Id       | Pattern    | Requirement                                                                                                                                                          |
| -------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0381 | ubiquitous | The Studio shall write /.tutors-bin/ into the .gitignore of every course it makes and into the standard setup a course without it gets.                              |
| STU-0382 | unwanted   | If the course's .gitignore does not leave out the bin, then the Studio shall commit nothing and offer the plan that adds it.                                         |
| STU-0383 | event      | When a lecturer pushes a course whose bin was committed before, the Studio shall take the bin off git's list and leave its files in the course folder.               |
| STU-0384 | event      | When a lecturer asks to empty the bin, the Studio shall show a plan that says how many files it deletes and that they can't be put back.                             |
| STU-0385 | event      | When a lecturer accepts emptying the bin, the Studio shall delete everything inside the course's bin, taking a link as itself, and nothing outside it.               |
| STU-0386 | unwanted   | If a plan would delete anything outside the course's bin, or delete and change other files in one go, then the Studio shall refuse it whole before anything changes. |
