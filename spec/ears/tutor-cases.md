# Judging the AI tutor's answers

| Id       | Pattern    | Requirement                                                                                                                                                                                                |
| -------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STU-0594 | event      | When a lecturer says an answer from the AI tutor is right, goes too far or should have been refused, the Studio shall show a plan that keeps the question, its place and what they said in ai-golden.yaml. |
| STU-0595 | event      | When a lecturer judges a question that is already kept at that place, the Studio shall keep only what they said last.                                                                                      |
| STU-0596 | event      | When a lecturer asks the judged questions again, the Studio shall ask each under the limits and the model there are now and say which the AI tutor gets wrong, and how.                                    |
| STU-0597 | event      | When a judged question comes out wrong that came out right the last time, the Studio shall say so, and which model answered then if it was another.                                                        |
| STU-0598 | event      | When a change moves, renames or removes a place a judged question is about, the Studio shall move or remove the question in the same change.                                                               |
| STU-0599 | ubiquitous | The Studio shall keep judged questions out of what changes for students and out of the course's findings.                                                                                                  |
| STU-0600 | event      | When a lecturer stops keeping a judged question, the Studio shall show a plan that takes it out of ai-golden.yaml.                                                                                         |
| STU-0601 | unwanted   | If ai-golden.yaml can't be read, then the Studio shall say what it couldn't take and leave the file as it is.                                                                                              |
