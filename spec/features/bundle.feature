Feature: The Tutors inside Studio
  As a lecturer who installs Studio and nothing else
  I want the reader, the generator and the rules inside it to be one tested Tutors release
  So that what Studio previews, builds and checks is what Tutors does, and an update moves them together

  tutors-bundle.json at the root of the repository names the Tutors release, the npm Tutors program and the
  Node it runs on, and lists each file the build downloads with its SHA-256 (ADRs 0043, 0085). `pnpm bundle pins`
  writes src/domain/bundle.ts, src-tauri/src/bundle.rs, the tools program (tools/main.ts) and package.json's
  `tutors` from it; `pnpm bundle fetch` downloads the parts.

  @stu-0566 @ears-ubiquitous
  Rule: The Studio shall build and check courses with the npm Tutors program and the Node that tutors-bundle.json names, and no other.

    Scenario: The pins are the manifest's
      Given the manifest in the repository
      Then the pins written from it are the ones in the repository
      And Studio builds with the manifest's Tutors program's "build"
      And Studio builds websites with the manifest's Tutors program's "website"

    Scenario: A changed manifest makes the pins stale
      Given a copy of the repository whose manifest names the Tutors program "tutors@5.5.0"
      When the pins are checked
      Then the check names "src/domain/bundle.ts", "src-tauri/src/bundle.rs", "tools/main.ts" and "package.json"

    Scenario: A manifest that names no version is refused
      Given a manifest whose Tutors program is "tutors"
      When it is read
      Then it is refused with "must be the npm Tutors program at a version"

    Scenario: A manifest from before Tutors 18.0 is refused
      Given a manifest that names a generator, tutors-lite and Deno
      When it is read
      Then it is refused with "must be the npm Tutors program at a version"

  @stu-0172 @ears-unwanted
  Rule: If a part of the bundle downloaded for a Studio build does not have the SHA-256 that tutors-bundle.json gives for it, then the Studio shall fail the build and name the part.

    Scenario: A part that changed after it was pinned
      Given a manifest with a part "reader" pinned to the SHA-256 of "the reader we tested"
      And the download now answers "a reader nobody tested"
      When the parts are fetched
      Then the build fails naming "reader"
      And no file is written for it

    Scenario: The part that was pinned
      Given a manifest with a part "reader" pinned to the SHA-256 of "the reader we tested"
      And the download now answers "the reader we tested"
      When the parts are fetched
      Then the part's file holds "the reader we tested"

  @stu-0173 @ears-ubiquitous
  Rule: The Studio shall say in Settings which Tutors release is inside it.

    Scenario: Studio 0.1.0 with Tutors 18.0.0
      Given Studio 0.1.0 built from a manifest naming Tutors "18.0.0"
      When the lecturer opens Settings
      Then Studio shall say "This is Studio 0.1.0, with Tutors 18.0.0 inside."

  @stu-0567 @ears-ubiquitous
  Rule: The Studio's Tutors tools shall be made from the npm Tutors program that tutors-bundle.json names, inside the official Node it names, and from no other.

    Scenario: The tools program takes Tutors from npm
      Given the manifest in the repository
      Then the tools program imports "tutors", which package.json pins at the manifest's version
      And the tools program's version names the manifest's Tutors program, its Node and its commit

    Scenario: Another version of the Tutors program is refused
      Given a Studio checkout whose node_modules holds "tutors" "5.3.0"
      When the tools are made there
      Then it is refused with "but node_modules has tutors@5.3.0: run pnpm install"

    Scenario: A Node that isn't the one released is refused
      Given nodejs.org answers a Node for "x86_64-unknown-linux-gnu" that its SHASUMS256.txt doesn't list that way
      When the tools are made for "x86_64-unknown-linux-gnu"
      Then it is refused with "but SHASUMS256.txt says"

  @stu-0220 @ears-event
  Rule: When tutors-mono-repo publishes a release newer than the one tutors-bundle.json names, the manifest bot shall open a pull request that moves the manifest and its pins to that release.

    Scenario: Tutors 18.1.0 is released
      Given the manifest in the repository names Tutors "18.0.0"
      When tutors-mono-repo releases "v18.1.0" at commit "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" with the Tutors program at "5.5.0" on Node "26.14.0"
      Then the manifest names Tutors "18.1.0", built from that commit
      And the pins name "tutors@5.5.0" and Node "26.14.0"

    Scenario: Nothing newer
      Given the manifest in the repository names Tutors "18.0.0"
      When tutors-mono-repo releases "v18.0.0" at commit "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" with the Tutors program at "5.4.0" on Node "26.13.0"
      Then the manifest is left as it is

  @stu-0221 @ears-state
  Rule: While tutors.dev runs a newer Tutors release than the one inside Studio, the Studio shall say so beside the preview.

    Scenario: Production is ahead
      Given Studio with Tutors "18.0.0" inside
      When tutors.dev answers that it runs Tutors "18.1.0"
      Then Studio says "tutors.dev runs Tutors 18.1.0, newer than the Tutors 18.0.0 inside Studio, so a page here can look a little different from what students see. A newer Studio will catch up."

    Scenario: Production is the same release
      Given Studio with Tutors "18.0.0" inside
      When tutors.dev answers that it runs Tutors "18.0.0"
      Then Studio says nothing about it

    Scenario: Production can't be asked
      Given Studio with Tutors "18.0.0" inside
      When tutors.dev can't be asked
      Then Studio says nothing about it

  @stu-0313 @ears-event
  Rule: When a developer runs `pnpm tauri dev` and the Tutors reader inside Studio is missing or built from another commit than tutors-bundle.json pins, the build shall say so and offer to build it.

    Scenario: No reader built yet
      Given a Studio checkout with no reader built
      Then the dev command shall say "The Tutors reader inside Studio isn't built"

    Scenario: A reader built from another commit
      Given a Studio checkout whose reader was built from another commit
      Then the dev command shall say "built from another Tutors commit"

    Scenario: The reader at the pinned commit
      Given a Studio checkout whose reader was built at the pinned commit
      Then the dev command shall say nothing about the reader

  @stu-0467 @ears-event
  Rule: When a developer runs `pnpm tauri dev` or `pnpm tauri build` and the Studio guide's build is missing or older than guide/, the command shall build it first, and say so if it can't.

    Scenario: No guide built yet
      Given a Studio checkout with no guide built
      Then the dev command shall build the guide

    Scenario: A guide older than guide/
      Given a Studio checkout whose guide was built before a page of guide/ changed
      Then the dev command shall build the guide

    Scenario: A guide built from guide/ as it is
      Given a Studio checkout whose guide was built after guide/ last changed
      Then the dev command shall leave the guide as it is

    Scenario: The guide can't be built
      Then the dev command shall say "Open the Studio guide will say it is missing"


  @stu-0321 @ears-event
  Rule: When a Tutors release names itself in a tutors-release.json, the manifest bot shall move tutors-bundle.json to that release's versions, its commit, and its reader file with that file's SHA-256.

    Scenario: Tutors 18.1.0 carries its reader
      Given the manifest in the repository names Tutors "18.0.0"
      When Tutors "18.1.0" is released with a tutors-release.json naming its reader file "tutors-reader-static-18.1.0.tar.gz"
      Then the manifest names Tutors "18.1.0", its Tutors program, its Node and its commit
      And the manifest's reader part is that file, with its SHA-256

    Scenario: Tutors 18.0.0 as it was released
      Given the manifest in the repository
      When the tutors-release.json Tutors 18.0.0 was released with is read
      Then it names the Tutors program "tutors@5.4.0" on Node "26.13.0", as the manifest does

    Scenario: A prerelease is left for testers
      Given the manifest in the repository names Tutors "18.0.0"
      When a candidate "18.1.0-rc.1" is released with a tutors-release.json
      Then the manifest is left as it is

    Scenario: A release manifest in a shape Studio doesn't read
      When a tutors-release.json of schema 3 is read
      Then it is refused with "schema 3 is not one this Studio reads"

  @stu-0322 @ears-state
  Rule: While tutors-bundle.json names a reader file from a Tutors release, the Studio build shall install the reader inside Studio from that file, building nothing.

    Scenario: The reader comes from the release
      Given a Studio checkout whose manifest names a Tutors release's reader file
      When the reader is installed
      Then the reader inside Studio is that file's reader, stamped with the release's commit

  @stu-0323 @ears-unwanted
  Rule: If the reader file of a Tutors release does not have the SHA-256 that tutors-bundle.json gives for it, then the Studio build shall refuse it, name it, and leave the reader inside Studio as it was.

    Scenario: A reader file that was changed
      Given a Studio checkout whose manifest names a Tutors release's reader file
      And the file served is not the one released
      When the reader is installed
      Then it is refused with "reader"
      And the reader inside Studio is as it was

  @stu-0324 @ears-unwanted
  Rule: If this computer's Node is older than the Node a tutors-mono-repo checkout names in its package.json, then `pnpm bundle reader` shall say which Node Tutors needs and which this computer has, and build nothing.

    Scenario: Node 24 where Tutors needs Node 26.13
      Given a tutors-mono-repo checkout that needs Node ">=26.13.0"
      When the reader is built on a computer with Node "v24.19.0"
      Then the build says "Tutors needs Node 26.13.0 or later to build its reader, and this computer has Node 24.19.0. Install Node 26"

    Scenario: Node new enough
      Given a tutors-mono-repo checkout that needs Node ">=26.13.0"
      When the reader is built on a computer with Node "v26.14.1"
      Then the build says nothing about Node

  @stu-0570 @ears-event
  Rule: When the manifest bot moves tutors-bundle.json to a Tutors release, the manifest bot shall pin package.json's `tutors` to that release's Tutors program, exactly.

    Scenario: Tutors 18.1.0 brings tutors 5.5.0
      Given a Studio checkout whose package.json has "tutors" at "5.4.0"
      When its pins are written for a manifest naming "tutors@5.5.0"
      Then package.json has "tutors" at "5.5.0"
      And the pins check finds nothing stale in package.json

  @stu-0571 @ears-unwanted
  Rule: If a newer Tutors release names itself in a tutors-release.json of schema 1, then the manifest bot shall leave tutors-bundle.json as it is and say that Studio no longer runs that release's JSR packages and Deno.

    Scenario: A late release of the Deno era
      Given the manifest in the repository names Tutors "18.0.0"
      When Tutors "18.0.1" is released with a tutors-release.json of schema 1
      Then the manifest bot says "names JSR packages and Deno (tutors-release.json schema 1), which this Studio no longer runs"

  @stu-0572 @ears-event
  Rule: When the manifest bot moves tutors-bundle.json to a newer Tutors release, the manifest bot shall raise Studio's patch version in every file that names it, in the same pull request.

    Scenario: Tutors 18.1.0 makes Studio 1.0.2
      Given a Studio checkout at version "1.0.1"
      When the manifest bot raises Studio's version
      Then package.json, tauri.conf.json, Cargo.toml and Cargo.lock name Studio "1.0.2"

    Scenario: A Beta becomes its own final version
      Then the version after "1.1.0-beta.2" is "1.1.0"

  @stu-0573 @ears-event
  Rule: When every check on the manifest bot's pull request has passed and none is running or failed, the bot shall merge it.

    Scenario: Every check passed
      Given the bot's pull request with every required check passed
      Then the bot shall "merge"

    Scenario: The installers are still being checked
      Given the bot's pull request with every required check passed but "Install and open (Windows setup)" still running
      Then the bot shall "wait"

    Scenario: A required check hasn't started
      Given the bot's pull request with every required check passed but "Build (macOS)" missing
      Then the bot shall "wait"

    Scenario: A check failed
      Given the bot's pull request with every required check passed but "Desktop journeys (Windows)" failed
      Then the bot shall "stop"

  @stu-0574 @ears-event
  Rule: When the bot merges its pull request, the bot shall tag the merge with Studio's new version, so that the release workflow drafts that release.

    Scenario: Studio 1.0.2 is tagged
      Given a Studio checkout at version "1.0.2"
      Then the bot tags the merge "v1.0.2", the tag the release workflow takes for that version

