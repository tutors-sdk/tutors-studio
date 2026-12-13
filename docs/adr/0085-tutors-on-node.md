# 0085. The Tutors inside Studio runs on Node, from npm

**Status:** Accepted
**Date:** 2026-12-13
**Supersedes in part:** [0043](0043-one-manifest-names-the-tutors-inside.md) (the manifest's generator, tutors-lite and Deno), [0044](0044-the-tutors-tools-beside-studio.md) (`deno compile` from a checkout)
**Builds on:** [0055](0055-keeping-pace-with-tutors.md), [0069](0069-tutors-releases-as-a-dependency.md)

## Context

Tutors 18.0.0 left JSR and Deno for npm (tutors-sdk/tutors-mono-repo#641): one `tutors` program on npm (5.4.0) builds a course for the reader (`tutors build`), as a website (`tutors website`) and checks it (`tutors validate`). The repository's `deno.json` files are gone, and its release manifest moved to schema 2: `{schema: 2, tutors, tag, commit, repository, prerelease, program: "tutors@5.4.0", node: "26.13.0", parts}`, where schema 1 named `generator`, `website` and `deno`.

Studio's manifest bot refused it on 12 December 2026 ("schema 2 is not one this Studio reads"), and nothing in Studio could build Tutors 18: the tools program was `deno compile`d with the pinned checkout's `deno.json`, and the fallback ran `deno run jsr:@tutors/tutors@...`.

## Decision

- **`tutors-bundle.json` names `program` and `node`** in place of `generator`, `website` and `deno`: `{tutors, program, node, reader, parts}`. `pnpm bundle pins` writes them into `src/domain/bundle.ts` (`TUTORS_PROGRAM`, `NODE_VERSION`), `src-tauri/src/bundle.rs` (`PROGRAM`), `tools/main.ts`, and package.json's `tutors` devDependency, exactly (STU-0570). `pnpm bundle pins --check` checks all of them. pnpm's minimum release age leaves `tutors` out, since the bot moves to a release the day it is out.
- **The release manifest.** `parseReleaseManifest` reads schemas 1 and 2. `bundleFromRelease` moves the manifest to a newer final release of schema 2 (STU-0321). A newer release of schema 1 is refused by name and leaves the manifest as it is (STU-0571). The tag fallback (ADR 0055) reads `packages/npm/tutors/package.json` and `.nvmrc` on the tag. After a bump the bot runs `pnpm install --no-frozen-lockfile`, so its pull request carries the lockfile too.
- **The Tutors tools program is a Node single executable** (STU-0567). `pnpm bundle tools [target]` bundles `tools/main.ts` with the pinned `tutors` from node_modules and Studio's command line into one ES module. It then writes the module into the official Node the manifest pins for that target, downloaded from nodejs.org and checked against that release's `SHASUMS256.txt`, with `node --build-sea`. macOS programs are signed ad hoc after, and a universal Mac program is two programs joined by `lipo`, as before. It needs no tutors-mono-repo checkout and no Deno, but making it needs Node 25.5 or later (`pnpm run doctor` says so). The program answers `build`, `website`, `validate` (the Tutors program's) and `studio` (ADR 0053), as before. This is the same recipe as the release's own `tutors-<target>` programs (tutors-mono-repo `scripts/release/tutors-program.mjs`), so Studio's tools are the release's program with Studio's command line added.
- **A copy without the tools runs `npx --yes tutors@<version>`** in place of `deno run jsr:` (STU-0568, STU-0569). The Rust allowlist accepts exactly `npx --version` and `npx --yes <pinned program> build|website`. On Windows, npx is started as `npx.cmd`. The guide's build and the front door's website run the pinned program from node_modules.
- **`@tutors/tutors-model-lib` stays on JSR** for the vendored course rules. It is not on npm, and pnpm's `jsr:` protocol still resolves it.

## Consequences

- Each tools program is about 160 MB (Node itself), close to what `deno compile` made.
- The release's own per-target `tutors` programs are still read but not carried, because Studio's tools also carry its command line.
- `TUTORS_VALIDATOR` can now be switched on with no new download, because the pinned program has `validate`. That is left for its own change.
