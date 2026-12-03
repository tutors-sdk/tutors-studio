# Videos to record

This week is listed under `ignore` in the course's `properties.yaml`, so Tutors hides it. Typing the PIN set by `ignorepin` shows it. In Studio, **Change this topic → Hide from students** does the hiding.

Each video slot in the guide is marked on its page with a 🎬 note and an HTML comment, `<!-- VIDEO: name -->`, that students never see.

| Slot                | Where                                                    | Length    |
| ------------------- | -------------------------------------------------------- | --------- |
| `welcome`           | Week 1, the panel note at the top                        | 2 minutes |
| `first-course`      | Week 2, lab **Your first course**                        | 4 minutes |
| `guided-mode`       | Week 2, lab **Your first course**, step **Guided mode**  | 3 minutes |
| `loading`           | Week 2, **Loading a course you already have**            | 3 minutes |
| `adding-material`   | Week 3, lab **Adding material**                          | 4 minutes |
| `upload-buttons`    | Week 3, lab **Adding material**, step **Upload buttons** | 2 minutes |
| `writing-pages`     | Week 3, lab **Writing pages**                            | 5 minutes |
| `check-and-publish` | Week 4, lab **Check and publish**                        | 4 minutes |
| `library`           | Week 5, **Your library**                                 | 3 minutes |
| `advanced-mode`     | Week 6, **Advanced mode**                                | 3 minutes |
| `ai-agents`         | Week 6, lab **Configuring AI agents**                    | 5 minutes |
| `dev-tutors`        | Week 6, lab **A development version of Tutors**          | 5 minutes |

## Putting a video in

Once a video is on YouTube:

1. Replace the 🎬 note and its comment with the player: `::video[src="<id>"]::`, where `<id>` is the part after `v=` in its address.
2. For a lab or a week, also add a file called `videoid` to its folder holding the id, so its card gets a video button. A start and end time can follow the id: `<id>?start=30&210`.
3. Run `pnpm test` in Studio: the test that checks the guide also checks every 🎬 note is gone from a page that has a video.
