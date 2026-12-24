# The AI tutor's limits

| Id       | Pattern    | Requirement                                                                                                                                                                  |
| -------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0576 | event      | When a lecturer chooses a level for the AI tutor, the Studio shall show a plan that writes the level and what happens to an answer to ai.yaml at the course root.            |
| STU-0577 | event      | When a lecturer takes the AI tutor off a course, the Studio shall show a plan that moves ai.yaml to the course's bin.                                                        |
| STU-0578 | event      | When a lecturer narrows the AI tutor at a topic or an item, the Studio shall show a plan that writes one rule for that place to ai.yaml.                                     |
| STU-0579 | unwanted   | If a lecturer asks for more from the AI tutor at a place than what is above it allows, then the Studio shall write nothing and say that something above already allows less. |
| STU-0580 | event      | When a change to the AI tutor allows less than a rule further down, the Studio shall take the wider limit out of that rule in the same plan.                                 |
| STU-0581 | event      | When a lecturer marks a lab step as holding a solution, the Studio shall show a plan that marks the step in ai.yaml by the name Tutors publishes it under.                   |
| STU-0582 | event      | When a lecturer asks what the AI tutor may do at a place, the Studio shall show the limit the AI platform works out there and the rules that set it.                         |
| STU-0583 | event      | When a change moves, renames or removes something the AI tutor's limits name, the Studio shall move or remove the limit in the same change.                                  |
| STU-0584 | ubiquitous | The Studio shall keep the AI tutor's limits so that Tutors builds and checks the course as it would without them.                                                            |
| STU-0585 | unwanted   | If the AI platform can't read ai.yaml, then the Studio shall say what it couldn't take and leave the file as it is.                                                          |
