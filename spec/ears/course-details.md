# Course details and card pictures

| Id           | Pattern    | Requirement                                                                                                                                                                                            |
| ------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| STU-0104     | event      | When a lecturer changes the course's title or credits, the Studio shall show a plan that rewrites only the course page's title line and the credits line in properties.yaml.                           |
| STU-0105     | event      | When a lecturer gives the course a start date, the Studio shall show a plan that writes a calendar dating each week of the course from that day.                                                       |
| STU-0106     | event      | When a lecturer chooses a picture for a card, the Studio shall show a plan that copies it into the item's folder, moves any earlier picture to the bin, and takes out an icon that would show instead. |
| STU-0107     | unwanted   | If a lecturer chooses a file that is not a picture for a card, then the Studio shall change nothing and name the kinds of file a card can show.                                                        |
| ~~STU-0108~~ | ubiquitous | ~~The Studio shall name a card's picture by its file name and never draw it.~~ Retired 2026-12-03: lecturers asked to see each card's picture as they work; replaced by STU-0492.                      |
| STU-0492     | ubiquitous | The Studio shall draw each card in the course with the picture, icon or usual icon Tutors shows on it, on its list and beside the picture's file name.                                                 |
| STU-0493     | event      | When a lecturer chooses an icon for a card, the Studio shall show a plan that writes the icon's Iconify name into the card's settings and moves any picture in its folder to the bin.                  |
| STU-0523     | event      | When a lecturer adds a video to a lecture's, lab's or topic's card, the Studio shall show a plan that writes the video's id into the folder's videoid file, where Tutors gives the card a video button. |
| STU-0524     | event      | When a lecturer gives a card's video a start or stop time, the Studio shall write the part to play after the video's id, as Tutors reads it. |
| STU-0525     | event      | When a lecturer takes a card's video off, the Studio shall show a plan that moves its videoid file to the bin. |
| STU-0526     | unwanted   | If a lecturer gives a video an address Studio can't read, a time that isn't a time, or a stop before its start, then the Studio shall say what to give instead and change nothing. |
