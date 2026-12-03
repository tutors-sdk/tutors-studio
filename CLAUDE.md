# Tutors Studio

A Tauri 2 + Svelte 5 desktop app that shows a lecturer their Tutors course folder the way Tutors reads it, explains what is wrong in a lecturer's words, and fixes it through accepted plans. The spec is the "Tutors Create — Validate, Guide" document (Parts 1b–1h); decisions are in `docs/adr/`.

## Rules that are not optional

- **Spec first.** A behaviour change starts as an EARS sentence with a new `STU-` id in `spec/ears/` (`pnpm ears:audit --next-id`), the same sentence as a tagged `Rule:` in `spec/features/`, and steps in `spec/steps/` that drive the headless adapter. `pnpm ears:audit` must pass. Ids are never reused.
- **Rings.** `src/domain` imports nothing; `src/application` imports only the domain; an adapter in `src/adapters/<port>/<impl>` imports the application, the domain and one SDK; `src/ui` never imports an adapter; only `src/main.ts` and `src/headless.ts` name adapters. `pnpm architecture` enforces it.
- **Plan, then apply.** Nothing writes to a course except `applyPlan` with a plan the lecturer accepted (ADR 0004).
- **No copy about rules.** Messages about a course come from `@tutors/course-rules`; never write a second sentence for the same finding.
- **Tokens only.** Colours, spacing and sizes come from `src/ui/paper-tokens.css` and DESIGN.md. Teal is for the single next action on a screen.
- **Never edit `vendor/`.** `vendor/course-rules` and `vendor/tutors-create` are unchanged copies until the packages are on JSR; changes go upstream to tutors-sdk/tutors-mono-repo.
- A new port, adapter, MCP schema change, token change or unpinned dependency needs an ADR.

## Commands

| Command                                                                                                                                                           | What                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm install`                                                                                                                                                    | dependencies                                                                                                                                           |
| `pnpm dev`                                                                                                                                                        | the UI in a browser, over a sample course in memory                                                                                                    |
| `pnpm tauri dev`                                                                                                                                                  | the desktop app                                                                                                                                        |
| `pnpm test`                                                                                                                                                       | domain, application, contract and EARS scenario tests                                                                                                  |
| `pnpm e2e:desktop`                                                                                                                                                | the `@desktop` journeys through the real window, on Windows (docs/testing.md, ADR 0047)                                                                |
| `pnpm test:rust`                                                                                                                                                  | the Rust side's tests (path guard, move semantics)                                                                                                     |
| `pnpm check`                                                                                                                                                      | svelte-check / TypeScript                                                                                                                              |
| `pnpm architecture`                                                                                                                                               | dependency-cruiser ring rules                                                                                                                          |
| `pnpm ears:audit`                                                                                                                                                 | register, features and steps agree                                                                                                                     |
| `pnpm bundle pins [--check]`, `pnpm bundle fetch`, `pnpm bundle guide`                                                                                            | write the Tutors pins from tutors-bundle.json; download and check its parts (ADR 0043); the Studio guide built for the Tutors inside Studio (ADR 0078) |
| `pnpm front-door [out] [--no-film]`                                                                                                                               | the website and its film, into `_site/` (ADR 0054)                                                                                                     |
| `pnpm headless library <folder> ... [--items\|--find <words>]`, `pnpm headless compose <parent> --name ... --from <library> --pick <course>:<item>@<week>`        | courses in library folders, checked (ADR 0061); a new course composed from them (ADR 0062)                                                             |
| `pnpm headless cards [--from <file>] [--find <words> [--add <course> <topic>]]`                                                                                   | the Tutors cards harvested from catalogue.tutors.dev by the release harness, searched, and one added to a topic as a link (ADR 0080)                   |
| `pnpm headless share <library> --course <course> [--item <item>] --to <registry> --publisher ... --licence ...`                                                   | a ready course, or one item, shared into a folder registry under a licence (ADR 0063); `gdrive:<id>` folders with `GOOGLE_DRIVE_TOKEN` (ADR 0064)      |
| `pnpm headless borrow <course> --from <library> --pick <course>:<item>@<folder or end>`                                                                           | weeks, units and items copied into a course you have (ADR 0070)                                                                                        |
| `pnpm headless new <parent> --guide`, `npx tsx scripts/guide-shots.ts [--only name,...]`                                                                          | the Studio guide course (`guide/`) made in a folder; its screenshots retaken from the browser preview (ADR 0072)                                       |
| `pnpm headless load <folder> <parent> --name <course>`                                                                                                            | a folder of material made into a new course                                                                                                            |
| `pnpm headless <folder> [check\|fix\|save\|save-website <parent>\|publish <site>\|live <tutors folder>\|changes\|push <msg>\|ignore-build\|empty-bin\|lab-names]` | Studio without a window                                                                                                                                |

On Linux the desktop build needs `libwebkit2gtk-4.1-dev`, `librsvg2-dev`, `libssl-dev` and `libdbus-1-dev` (the keychain).

## Design method

Impeccable (pbakaus/impeccable) is the UI method, against DESIGN.md as the contract (ADR 0011). Install its skills with `npx -y skills add pbakaus/impeccable --skill impeccable --agent claude-code` and commit `.claude/skills`.

## Merging

Claude merges its own Studio PRs once CI is green on every OS; Leigh reviews after.
