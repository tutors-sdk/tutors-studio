# Where a new course goes

Every way of making a course (New course, a reference course, a template, loading a folder of material, composing from the library, next year's course, the sample and the Studio guide) makes the course's own folder, named after the course, inside Studio's home folder, with no folder chooser. With no home folder yet, Studio asks for one folder once and keeps it as home. New course names the folder it will make and offers Put it somewhere else for this one course.

| Id       | Pattern    | Requirement                                                                                                                                                               |
| -------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0462 | state      | While a home folder is set, the Studio shall make each new course in a folder named after the course inside the home folder, without asking for a folder.                 |
| STU-0463 | event      | When a lecturer creates a course while no home folder is set, the Studio shall ask for a folder once, keep it as the home folder, and make the course's folder inside it. |
| STU-0464 | event      | When the lecturer chooses Put it somewhere else on New course and picks a folder, the Studio shall make that course's folder there and leave the home folder as it is.    |
| STU-0465 | ubiquitous | The Studio shall name, on New course's last step, the folder it will make for the course.                                                                                 |
| STU-0466 | unwanted   | If the lecturer cancels the folder chooser while no home folder is set, then the Studio shall create nothing and keep no home folder.                                     |
