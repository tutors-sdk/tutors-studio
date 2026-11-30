---
icon:
  type: fluent-emoji:desktop-computer
---

# Studio from a terminal

Every journey without a window, for scripts and CI.

[[toc]]

`tutors-studio` (or `pnpm headless` in a clone of Studio) is Studio without a window. It runs the same steps as the app, over the files on disk. Each command that changes a course applies its plan straight away, as if you'd accepted it, and prints `Done: …` with the plan's summary.

## Get the command

In Advanced mode, press **Settings → Advanced → Add the command line to this computer**. On Windows Studio adds its command folder to your PATH; on macOS and Linux it puts the command in `~/.local/bin`. Open a new terminal.

## Making a course

```sh
tutors-studio templates                                          # the template and every reference course, with ids
tutors-studio new ~/courses --name "Web Development II" --example web-dev-2
tutors-studio new ~/courses --name "Web Development" --template lecture-lab --weeks 12
tutors-studio new ~/courses --name "Web Development" --weeks 12 --lectures 1 --labs 1 --project
tutors-studio new ~/courses --sample
tutors-studio load ~/Desktop/web-dev-material ~/courses --name "Web Development" --start 2026-09-14
```

## Checking, fixing and arranging

```sh
tutors-studio ~/courses/web-development-ii              # check: exit 0 when ready, 1 with errors
tutors-studio ~/courses/web-development-ii fix          # Fix all safe, then check
tutors-studio <course> arrange "reorder topic-01 book-02 talk-01"
tutors-studio <course> arrange "retitle topic-01/talk-01 How the web works"
tutors-studio <course> arrange "hide topic-03"
tutors-studio <course> undo                             # put back the latest change
```

## Saving and publishing

```sh
tutors-studio <course> save                             # check, and add the standard setup
tutors-studio <course> save-website ~/Desktop           # tutors-lite, as <course>-website
NETLIFY_AUTH_TOKEN=... tutors-studio <course> publish web-dev-2026
tutors-studio <course> push "Week 3 slides"             # add, commit and push
```

## Your library

```sh
tutors-studio library ~/Teaching --items
tutors-studio compose ~/courses --name "Mixed" --from ~/Teaching --pick "web-dev:topic-01@1"
tutors-studio share ~/Teaching --course web-dev --to /Volumes/Shared/registry --publisher "Leigh" --licence CC-BY-4.0
```

## In CI

`check` exits with 1 when the course has an error, so a script or a CI job can stop on it. Studio's checks are the rules `tutors validate` runs, from `@tutors/course-rules`, so a course that passes here passes there.

```sh
tutors-studio ~/courses/web-development-ii check || echo "Fix the course before publishing"
```

## Exit codes

| Code | Means                                                    |
| ---- | -------------------------------------------------------- |
| `0`  | Success, or a clean check                                |
| `1`  | The course has errors, or a change was blocked           |
| `2`  | A command Studio doesn't know; it lists the ones it does |
