# Videos to record

This topic is listed under `ignore` in the course's `properties.yaml`, so Tutors hides it. Typing the PIN set by `ignorepin` shows it. In Studio, **Change this topic → Hide from students** does the hiding.

Each video slot in the guide is marked on its page with a 🎬 note and an HTML comment, `<!-- VIDEO: name -->`, that students never see.

| Slot                | Where                                                                                                   | Length     |
| ------------------- | ------------------------------------------------------------------------------------------------------- | ---------- |
| `welcome`           | Welcome to Studio, the panel note at the top                                                            | 2 minutes  |
| `first-course`      | Your first course, lab **Your first course** (recorded: `img/02-wizard.mp4`, the wizard clip)           | 40 seconds |
| `starter-course`    | Your first course, lab **Build the starter course** (recorded: the whole film and a clip on every step) | 6½ minutes |
| `guided-mode`       | Your first course, lab **More ways to start a course**, step **Guided mode**                            | 3 minutes  |
| `loading`           | Your first course, **Loading a course you already have**                                                | 3 minutes  |
| `adding-material`   | Adding and writing, lab **Adding material**                                                             | 4 minutes  |
| `upload-buttons`    | Adding and writing, lab **Adding material**, step **Upload buttons**                                    | 2 minutes  |
| `writing-pages`     | Adding and writing, lab **Writing pages**                                                               | 5 minutes  |
| `check-and-publish` | Arranging, checking and publishing, lab **Check and publish**                                           | 4 minutes  |
| `library`           | The term and your library, **Your library**                                                             | 3 minutes  |
| `advanced-mode`     | Advanced Studio, **Advanced mode**                                                                      | 3 minutes  |
| `ai-agents`         | Advanced Studio, lab **Configuring AI agents**                                                          | 5 minutes  |
| `dev-tutors`        | Advanced Studio, lab **A development version of Tutors**                                                | 5 minutes  |

## Putting a video in

Once a video is on YouTube:

1. Replace the 🎬 note and its comment with the player: `::video[src="<id>"]::`, where `<id>` is the part after `v=` in its address.
2. For a lab or a topic, also add a file called `videoid` to its folder holding the id, so its card gets a video button. A start and end time can follow the id: `<id>?start=30&210`.
3. Run `pnpm test` in Studio: the test that checks the guide also checks every 🎬 note is gone from a page that has a video.
