import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import {
  bumpBundle,
  bundleFromRelease,
  bundleTools,
  officialNode,
  writePins,
  installReader,
  nodeProblem,
  parseReleaseManifest,
  type TutorsReleaseManifest,
  fetchParts,
  parseBundle,
  pinsFor,
  READER_FOLDER,
  READER_STAMP,
  readBundle,
  readerState,
  guideState,
  GUIDE_BUILD,
  sha256,
  stalePins,
  type Bundle,
} from "../../scripts/bundle.ts";
import { GUIDE_NOT_BUILT, guideNeedsBuild, readerNotice } from "../../scripts/tauri.ts";
import { nextPatch, raiseVersion, REQUIRED_CHECKS, tagFor, VERSION_FILES, verdict, type CheckRun } from "../../scripts/bot-release.ts";
import { TUTORS_RELEASE } from "../../src/domain/bundle.ts";
import { TUTORS_GENERATOR, WEBSITE_GENERATOR } from "../../src/domain/publish.ts";
import { createUpdates } from "../../src/application/use-cases/updates.ts";
import { noUpdates } from "../../src/adapters/updates/none/no-updates.ts";
import type { UpdatesPort } from "../../src/application/ports/updates.ts";

const feature = await loadFeature("spec/features/bundle.feature");
const text = (words: string) => new TextEncoder().encode(words);

describeFeature(feature, ({ Rule, AfterEachScenario }) => {
  let bundle: Bundle;
  let root = "";
  let stale: string[] = [];
  let refusal = "";
  let answer = "";
  let failure = "";
  let said = "";

  AfterEachScenario(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = "";
    failure = "";
  });

  const temporary = () => (root ||= mkdtempSync(join(tmpdir(), "studio-bundle-")));

  Rule("The Studio shall build and check courses with the npm Tutors program and the Node that tutors-bundle.json names, and no other.", ({ RuleScenario }) => {
    RuleScenario("The pins are the manifest's", ({ Given, Then, And }) => {
      Given("the manifest in the repository", () => {
        bundle = readBundle();
      });
      Then("the pins written from it are the ones in the repository", () => expect(stalePins()).toEqual([]));
      And("Studio builds with the manifest's Tutors program's {string}", (_, command: string) => expect(TUTORS_GENERATOR).toBe(`${bundle.program} ${command}`));
      And("Studio builds websites with the manifest's Tutors program's {string}", (_, command: string) => expect(WEBSITE_GENERATOR).toBe(`${bundle.program} ${command}`));
    });
    RuleScenario("A changed manifest makes the pins stale", ({ Given, When, Then }) => {
      Given("a copy of the repository whose manifest names the Tutors program {string}", (_, program: string) => {
        const dir = temporary();
        for (const [path, contents] of Object.entries(pinsFor(readBundle()))) {
          mkdirSync(join(dir, path, ".."), { recursive: true });
          writeFileSync(join(dir, path), contents);
        }
        writeFileSync(join(dir, "tutors-bundle.json"), JSON.stringify({ ...readBundle(), program }));
      });
      When("the pins are checked", () => {
        stale = stalePins(root);
      });
      Then("the check names {string}, {string}, {string} and {string}", (_, first: string, second: string, third: string, fourth: string) =>
        expect(stale).toEqual([first, second, third, fourth]),
      );
    });
    RuleScenario("A manifest that names no version is refused", ({ Given, When, Then }) => {
      let manifest = "";
      Given("a manifest whose Tutors program is {string}", (_, program: string) => {
        manifest = JSON.stringify({ ...readBundle(), program });
      });
      When("it is read", () => {
        try {
          parseBundle(manifest);
        } catch (error) {
          refusal = (error as Error).message;
        }
      });
      Then("it is refused with {string}", (_, words: string) => expect(refusal).toContain(words));
    });
    RuleScenario("A manifest from before Tutors 18.0 is refused", ({ Given, When, Then }) => {
      let manifest = "";
      Given("a manifest that names a generator, tutors-lite and Deno", () => {
        const { program: _program, node: _node, ...rest } = readBundle();
        manifest = JSON.stringify({ ...rest, tutors: "17.1.0", generator: "@tutors/tutors@5.3.0", website: "@tutors/tutors-lite@5.3.0", deno: "2.9.6" });
      });
      When("it is read", () => {
        refusal = "";
        try {
          parseBundle(manifest);
        } catch (error) {
          refusal = (error as Error).message;
        }
      });
      Then("it is refused with {string}", (_, words: string) => expect(refusal).toContain(words));
    });
  });

  Rule(
    "If a part of the bundle downloaded for a Studio build does not have the SHA-256 that tutors-bundle.json gives for it, then the Studio shall fail the build and name the part.",
    ({ RuleScenario }) => {
      const pinned = (_: unknown, name: string, contents: string) => {
        bundle = { ...readBundle(), parts: [{ name, url: `https://example.test/${name}.tar.gz`, sha256: sha256(text(contents)), file: `bundle/${name}.tar.gz` }] };
      };
      const answers = (_: unknown, contents: string) => {
        answer = contents;
      };
      const fetched = async () => {
        try {
          await fetchParts(bundle, temporary(), async () => new Response(text(answer)));
        } catch (error) {
          failure = (error as Error).message;
        }
      };
      RuleScenario("A part that changed after it was pinned", ({ Given, And, When, Then }) => {
        Given("a manifest with a part {string} pinned to the SHA-256 of {string}", pinned);
        And("the download now answers {string}", answers);
        When("the parts are fetched", fetched);
        Then("the build fails naming {string}", (_, name: string) => expect(failure).toMatch(new RegExp(`^  ${name} \\(`, "m")));
        And("no file is written for it", () => expect(existsSync(join(root, bundle.parts[0].file))).toBe(false));
      });
      RuleScenario("The part that was pinned", ({ Given, And, When, Then }) => {
        Given("a manifest with a part {string} pinned to the SHA-256 of {string}", pinned);
        And("the download now answers {string}", answers);
        When("the parts are fetched", fetched);
        Then("the part's file holds {string}", (_, contents: string) => {
          expect(failure).toBe("");
          expect(readFileSync(join(root, bundle.parts[0].file), "utf8")).toBe(contents);
        });
      });
    },
  );

  Rule("The Studio shall say in Settings which Tutors release is inside it.", ({ RuleScenario }) => {
    RuleScenario("Studio 0.1.0 with Tutors 18.0.0", ({ Given, When, Then }) => {
      Given("Studio 0.1.0 built from a manifest naming Tutors {string}", (_, release: string) => expect(TUTORS_RELEASE).toBe(release));
      When("the lecturer opens Settings", async () => {
        said = await createUpdates(noUpdates("0.1.0")).inside();
      });
      Then("Studio shall say {string}", (_, words: string) => expect(said).toBe(words));
    });
  });

  Rule(
    "The Studio's Tutors tools shall be made from the npm Tutors program that tutors-bundle.json names, inside the official Node it names, and from no other.",
    ({ RuleScenario }) => {
      RuleScenario("The tools program takes Tutors from npm", ({ Given, Then, And }) => {
        Given("the manifest in the repository", () => {
          bundle = readBundle();
        });
        Then("the tools program imports {string}, which package.json pins at the manifest's version", (_, name: string) => {
          const tools = readFileSync("tools/main.ts", "utf8");
          expect(tools).toContain(`from ${JSON.stringify(name)};`);
          expect(tools).not.toContain("jsr:");
          expect(tools).not.toContain("Deno.");
          const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { devDependencies: Record<string, string> };
          expect(`${name}@${pkg.devDependencies[name]}`).toBe(bundle.program);
        });
        And("the tools program's version names the manifest's Tutors program, its Node and its commit", () =>
          expect(readFileSync("tools/main.ts", "utf8")).toContain(`${bundle.program} on Node ${bundle.node}, from ${bundle.reader.repository}@${bundle.reader.commit.slice(0, 7)}`),
        );
      });
      RuleScenario("Another version of the Tutors program is refused", ({ Given, When, Then }) => {
        Given("a Studio checkout whose node_modules holds {string} {string}", (_, name: string, version: string) => {
          const dir = temporary();
          mkdirSync(join(dir, "node_modules", name), { recursive: true });
          writeFileSync(join(dir, "node_modules", name, "package.json"), JSON.stringify({ name, version }));
        });
        When("the tools are made there", async () => {
          try {
            await bundleTools(readBundle(), root);
          } catch (error) {
            refusal = (error as Error).message;
          }
        });
        Then("it is refused with {string}", (_, words: string) => expect(refusal).toContain(words));
      });
      RuleScenario("A Node that isn't the one released is refused", ({ Given, When, Then }) => {
        let nodejs: typeof fetch;
        Given("nodejs.org answers a Node for {string} that its SHASUMS256.txt doesn't list that way", () => {
          const { node } = readBundle();
          nodejs = (async (url: string) =>
            String(url).endsWith("SHASUMS256.txt")
              ? new Response(`${"0".repeat(64)}  node-v${node}-linux-x64.tar.gz\n`)
              : new Response(text("not the Node that was released"))) as unknown as typeof fetch;
        });
        When("the tools are made for {string}", async (_, target: string) => {
          try {
            await officialNode(target, readBundle().node, temporary(), nodejs);
          } catch (error) {
            refusal = (error as Error).message;
          }
        });
        Then("it is refused with {string}", (_, words: string) => {
          expect(refusal).toContain(words);
          expect(existsSync(join(root, ".cache", "node"))).toBe(false);
        });
      });
    },
  );

  Rule(
    "When tutors-mono-repo publishes a release newer than the one tutors-bundle.json names, the manifest bot shall open a pull request that moves the manifest and its pins to that release.",
    ({ RuleScenario }) => {
      let moved: Bundle | null = null;
      const names = (_: unknown, version: string) => {
        bundle = readBundle();
        expect(bundle.tutors).toBe(version);
      };
      const releases = (_: unknown, tag: string, commit: string, program: string, node: string) => void (moved = bumpBundle(bundle, { tutors: tag, commit, program, node }));
      RuleScenario("Tutors 18.1.0 is released", ({ Given, When, Then, And }) => {
        Given("the manifest in the repository names Tutors {string}", names);
        When("tutors-mono-repo releases {string} at commit {string} with the Tutors program at {string} on Node {string}", releases);
        Then("the manifest names Tutors {string}, built from that commit", (_, version: string) => {
          expect(moved?.tutors).toBe(version);
          expect(moved?.reader.commit).toBe("a".repeat(40));
        });
        And("the pins name {string} and Node {string}", (_, program: string, node: string) => {
          const pins = pinsFor(moved!)["src/domain/bundle.ts"];
          expect(pins).toContain(`TUTORS_PROGRAM = "${program}"`);
          expect(pins).toContain(`NODE_VERSION = "${node}"`);
        });
      });
      RuleScenario("Nothing newer", ({ Given, When, Then }) => {
        Given("the manifest in the repository names Tutors {string}", names);
        When("tutors-mono-repo releases {string} at commit {string} with the Tutors program at {string} on Node {string}", releases);
        Then("the manifest is left as it is", () => expect(moved).toBeNull());
      });
    },
  );

  Rule("While tutors.dev runs a newer Tutors release than the one inside Studio, the Studio shall say so beside the preview.", ({ RuleScenario }) => {
    let production: string | null = null;
    const ask = () => {
      const port: UpdatesPort = { ...noUpdates("0.1.0"), productionTutors: async () => production };
      return createUpdates(port).productionAhead();
    };
    const inside = (_: unknown, version: string) => expect(TUTORS_RELEASE).toBe(version);
    RuleScenario("Production is ahead", ({ Given, When, Then }) => {
      Given("Studio with Tutors {string} inside", inside);
      When("tutors.dev answers that it runs Tutors {string}", (_, version: string) => void (production = version));
      Then("Studio says {string}", async (_, words: string) => expect(await ask()).toBe(words));
    });
    RuleScenario("Production is the same release", ({ Given, When, Then }) => {
      Given("Studio with Tutors {string} inside", inside);
      When("tutors.dev answers that it runs Tutors {string}", (_, version: string) => void (production = version));
      Then("Studio says nothing about it", async () => expect(await ask()).toBeNull());
    });
    RuleScenario("Production can't be asked", ({ Given, When, Then }) => {
      Given("Studio with Tutors {string} inside", inside);
      When("tutors.dev can't be asked", () => void (production = null));
      Then("Studio says nothing about it", async () => expect(await ask()).toBeNull());
    });
  });

  Rule(
    "When a developer runs `pnpm tauri dev` and the Tutors reader inside Studio is missing or built from another commit than tutors-bundle.json pins, the build shall say so and offer to build it.",
    ({ RuleScenario }) => {
      /** A checkout with this repository's manifest, and the reader built from `commit` (null: not built). */
      const checkout = (commit: string | null, stamped = true) => {
        root = mkdtempSync(join(tmpdir(), "studio-dev-"));
        writeFileSync(join(root, "tutors-bundle.json"), readFileSync("tutors-bundle.json"));
        if (commit === null) return;
        mkdirSync(join(root, READER_FOLDER), { recursive: true });
        writeFileSync(join(root, READER_FOLDER, "200.html"), "<html></html>");
        if (stamped) writeFileSync(join(root, READER_FOLDER, READER_STAMP), `${commit}\n`);
      };
      const says = (_: unknown, words: string) => expect(readerNotice(readerState(root))).toContain(words);
      RuleScenario("No reader built yet", ({ Given, Then }) => {
        Given("a Studio checkout with no reader built", () => checkout(null));
        Then("the dev command shall say {string}", says);
      });
      RuleScenario("A reader built from another commit", ({ Given, Then }) => {
        Given("a Studio checkout whose reader was built from another commit", () => checkout("0".repeat(40)));
        Then("the dev command shall say {string}", says);
      });
      RuleScenario("The reader at the pinned commit", ({ Given, Then }) => {
        Given("a Studio checkout whose reader was built at the pinned commit", () => checkout(readBundle().reader.commit));
        Then("the dev command shall say nothing about the reader", () => expect(readerNotice(readerState(root))).toBeNull());
      });
    },
  );

  Rule(
    "When a developer runs `pnpm tauri dev` or `pnpm tauri build` and the Studio guide's build is missing or older than guide/, the command shall build it first, and say so if it can't.",
    ({ RuleScenario }) => {
      /** A checkout with one page in guide/, and the guide built (or not) `age` ms after that page last changed. */
      const checkout = (age: number | null) => {
        root = mkdtempSync(join(tmpdir(), "studio-guide-"));
        mkdirSync(join(root, "guide"), { recursive: true });
        writeFileSync(join(root, "guide", "course.md"), "# Tutors Studio guide");
        if (age === null) return;
        mkdirSync(join(root, GUIDE_BUILD), { recursive: true });
        writeFileSync(join(root, GUIDE_BUILD, "tutors.json"), "{}");
        const page = statSync(join(root, "guide", "course.md")).mtime.getTime() / 1000;
        utimesSync(join(root, GUIDE_BUILD, "tutors.json"), page + age / 1000, page + age / 1000);
      };
      RuleScenario("No guide built yet", ({ Given, Then }) => {
        Given("a Studio checkout with no guide built", () => checkout(null));
        Then("the dev command shall build the guide", () => expect(guideNeedsBuild(guideState(root))).toBe(true));
      });
      RuleScenario("A guide older than guide/", ({ Given, Then }) => {
        Given("a Studio checkout whose guide was built before a page of guide/ changed", () => checkout(-60_000));
        Then("the dev command shall build the guide", () => expect(guideNeedsBuild(guideState(root))).toBe(true));
      });
      RuleScenario("A guide built from guide/ as it is", ({ Given, Then }) => {
        Given("a Studio checkout whose guide was built after guide/ last changed", () => checkout(60_000));
        Then("the dev command shall leave the guide as it is", () => expect(guideNeedsBuild(guideState(root))).toBe(false));
      });
      RuleScenario("The guide can't be built", ({ Then }) => {
        Then("the dev command shall say {string}", (_, words: string) => expect(GUIDE_NOT_BUILT).toContain(words));
      });
    },
  );
  /** A Tutors release's tutors-release.json, with its reader file's SHA-256 (ADR 0069). */
  const releaseOf = (tutors: string, readerSha = "c".repeat(64)): TutorsReleaseManifest => ({
    schema: 2,
    tutors,
    tag: `v${tutors}`,
    commit: "d".repeat(40),
    repository: "tutors-sdk/tutors-mono-repo",
    prerelease: tutors.includes("-"),
    program: "tutors@5.5.0",
    node: "26.14.0",
    parts: [
      {
        name: "reader",
        asset: `tutors-reader-static-${tutors}.tar.gz`,
        url: `https://github.com/tutors-sdk/tutors-mono-repo/releases/download/v${tutors}/tutors-reader-static-${tutors}.tar.gz`,
        sha256: readerSha,
      },
      {
        name: "tutors-x86_64-unknown-linux-gnu",
        asset: "tutors-x86_64-unknown-linux-gnu",
        target: "x86_64-unknown-linux-gnu",
        url: "https://github.com/tutors-sdk/tutors-mono-repo/releases/download/x/tutors-x86_64-unknown-linux-gnu",
        sha256: "e".repeat(64),
      },
    ],
  });

  Rule(
    "When a Tutors release names itself in a tutors-release.json, the manifest bot shall move tutors-bundle.json to that release's versions, its commit, and its reader file with that file's SHA-256.",
    ({ RuleScenario }) => {
      let moved: Bundle | null = null;
      const names = (_: unknown, version: string) => {
        bundle = readBundle();
        expect(bundle.tutors).toBe(version);
      };
      RuleScenario("Tutors 18.1.0 carries its reader", ({ Given, When, Then, And }) => {
        Given("the manifest in the repository names Tutors {string}", names);
        When("Tutors {string} is released with a tutors-release.json naming its reader file {string}", (_, tutors: string) => {
          moved = bundleFromRelease(bundle, parseReleaseManifest(JSON.stringify(releaseOf(tutors))));
        });
        Then("the manifest names Tutors {string}, its Tutors program, its Node and its commit", (_, version: string) => {
          expect(moved).toMatchObject({ tutors: version, program: "tutors@5.5.0", node: "26.14.0", reader: { commit: "d".repeat(40) } });
        });
        And("the manifest's reader part is that file, with its SHA-256", () => {
          expect(moved?.parts).toEqual([
            { name: "reader", url: releaseOf("18.1.0").parts[0].url, sha256: "c".repeat(64), file: ".cache/parts/tutors-reader-static-18.1.0.tar.gz" },
          ]);
        });
      });
      RuleScenario("Tutors 18.0.0 as it was released", ({ Given, When, Then }) => {
        let released: TutorsReleaseManifest;
        Given("the manifest in the repository", () => {
          bundle = readBundle();
        });
        When("the tutors-release.json Tutors 18.0.0 was released with is read", () => {
          released = parseReleaseManifest(readFileSync("tests/fixtures/tutors-release-18.0.0.json", "utf8"));
        });
        Then("it names the Tutors program {string} on Node {string}, as the manifest does", (_, program: string, node: string) => {
          expect(released).toMatchObject({ schema: 2, program, node });
          expect(bundle).toMatchObject({ program, node, reader: { commit: released.commit } });
          expect(bundle.parts.find((part) => part.name === "reader")?.sha256).toBe(released.parts.find((part) => part.name === "reader")?.sha256);
        });
      });
      RuleScenario("A prerelease is left for testers", ({ Given, When, Then }) => {
        Given("the manifest in the repository names Tutors {string}", names);
        When("a candidate {string} is released with a tutors-release.json", (_, tutors: string) => void (moved = bundleFromRelease(bundle, releaseOf(tutors))));
        Then("the manifest is left as it is", () => expect(moved).toBeNull());
      });
      RuleScenario("A release manifest in a shape Studio doesn't read", ({ When, Then }) => {
        When("a tutors-release.json of schema 3 is read", () => {
          try {
            parseReleaseManifest(JSON.stringify({ ...releaseOf("18.1.0"), schema: 3 }));
          } catch (error) {
            refusal = (error as Error).message;
          }
        });
        Then("it is refused with {string}", (_, words: string) => expect(refusal).toContain(words));
      });
    },
  );

  /** A Studio checkout whose manifest names a release's reader file, served by `get`; the reader there before is "old". */
  let served: Uint8Array;
  const releaseCheckout = () => {
    root = mkdtempSync(join(tmpdir(), "studio-release-"));
    const built = join(root, "built", "reader");
    mkdirSync(join(built, "_app"), { recursive: true });
    writeFileSync(join(built, "200.html"), "<html>released reader</html>");
    writeFileSync(join(built, "_app", "start.js"), "export {}");
    execFileSync("tar", ["-czf", "../reader.tar.gz", "reader"], { cwd: join(root, "built") });
    served = new Uint8Array(readFileSync(join(root, "reader.tar.gz")));
    const release = releaseOf("99.0.0", sha256(served));
    bundle = bundleFromRelease(readBundle(), release)!;
    mkdirSync(join(root, READER_FOLDER), { recursive: true });
    writeFileSync(join(root, READER_FOLDER, "200.html"), "old");
  };
  const install = async () => {
    try {
      await installReader(bundle, root, (async () => new Response(new Blob([served as Uint8Array<ArrayBuffer>]))) as unknown as typeof fetch);
    } catch (error) {
      refusal = (error as Error).message;
    }
  };

  Rule(
    "While tutors-bundle.json names a reader file from a Tutors release, the Studio build shall install the reader inside Studio from that file, building nothing.",
    ({ RuleScenario }) => {
      RuleScenario("The reader comes from the release", ({ Given, When, Then }) => {
        Given("a Studio checkout whose manifest names a Tutors release's reader file", releaseCheckout);
        When("the reader is installed", install);
        Then("the reader inside Studio is that file's reader, stamped with the release's commit", () => {
          expect(readFileSync(join(root, READER_FOLDER, "200.html"), "utf8")).toBe("<html>released reader</html>");
          expect(readFileSync(join(root, READER_FOLDER, "_app", "start.js"), "utf8")).toBe("export {}");
          expect(readFileSync(join(root, READER_FOLDER, READER_STAMP), "utf8").trim()).toBe("d".repeat(40));
        });
      });
    },
  );

  Rule(
    "If the reader file of a Tutors release does not have the SHA-256 that tutors-bundle.json gives for it, then the Studio build shall refuse it, name it, and leave the reader inside Studio as it was.",
    ({ RuleScenario }) => {
      RuleScenario("A reader file that was changed", ({ Given, When, Then, And }) => {
        Given("a Studio checkout whose manifest names a Tutors release's reader file", releaseCheckout);
        And("the file served is not the one released", () => void (served = text("something else")));
        When("the reader is installed", install);
        Then("it is refused with {string}", (_, words: string) => expect(refusal).toContain(words));
        And("the reader inside Studio is as it was", () => expect(readFileSync(join(root, READER_FOLDER, "200.html"), "utf8")).toBe("old"));
      });
    },
  );
  Rule(
    "If this computer's Node is older than the Node a tutors-mono-repo checkout names in its package.json, then `pnpm bundle reader` shall say which Node Tutors needs and which this computer has, and build nothing.",
    ({ RuleScenario }) => {
      let problem: string | null = null;
      const needs = (_: unknown, wanted: string) => {
        root = mkdtempSync(join(tmpdir(), "studio-node-"));
        writeFileSync(join(root, "package.json"), JSON.stringify({ name: "tutors-mono-repo", engines: { node: wanted } }));
      };
      const builtWith = (_: unknown, node: string) => void (problem = nodeProblem(root, node));
      RuleScenario("Node 24 where Tutors needs Node 26.13", ({ Given, When, Then }) => {
        Given("a tutors-mono-repo checkout that needs Node {string}", needs);
        When("the reader is built on a computer with Node {string}", builtWith);
        Then("the build says {string}", (_, words: string) => expect(problem).toContain(words));
      });
      RuleScenario("Node new enough", ({ Given, When, Then }) => {
        Given("a tutors-mono-repo checkout that needs Node {string}", needs);
        When("the reader is built on a computer with Node {string}", builtWith);
        Then("the build says nothing about Node", () => expect(problem).toBeNull());
      });
    },
  );

  Rule(
    "When the manifest bot moves tutors-bundle.json to a Tutors release, the manifest bot shall pin package.json's `tutors` to that release's Tutors program, exactly.",
    ({ RuleScenario }) => {
      RuleScenario("Tutors 18.1.0 brings tutors 5.5.0", ({ Given, When, Then, And }) => {
        Given("a Studio checkout whose package.json has {string} at {string}", (_, name: string, version: string) => {
          const dir = temporary();
          for (const path of ["src/domain", "src-tauri/src", "tools"]) mkdirSync(join(dir, path), { recursive: true });
          writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "tutors-studio", devDependencies: { [name]: version, vite: "^8.3.6" } }, null, 2));
        });
        When("its pins are written for a manifest naming {string}", (_, program: string) => {
          bundle = { ...readBundle(), program };
          writeFileSync(join(root, "tutors-bundle.json"), JSON.stringify(bundle));
          writePins(bundle, root);
        });
        Then("package.json has {string} at {string}", (_, name: string, version: string) => {
          const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { devDependencies: Record<string, string> };
          expect(pkg.devDependencies).toEqual({ [name]: version, vite: "^8.3.6" });
        });
        And("the pins check finds nothing stale in package.json", () => expect(stalePins(root)).toEqual([]));
      });
    },
  );

  Rule(
    "If a newer Tutors release names itself in a tutors-release.json of schema 1, then the manifest bot shall leave tutors-bundle.json as it is and say that Studio no longer runs that release's JSR packages and Deno.",
    ({ RuleScenario }) => {
      RuleScenario("A late release of the Deno era", ({ Given, When, Then }) => {
        let moved: Bundle | null = null;
        Given("the manifest in the repository names Tutors {string}", (_, version: string) => {
          bundle = readBundle();
          expect(bundle.tutors).toBe(version);
        });
        When("Tutors {string} is released with a tutors-release.json of schema 1", (_, tutors: string) => {
          const { program: _program, node: _node, ...rest } = releaseOf(tutors) as Extract<TutorsReleaseManifest, { schema: 2 }>;
          const denoEra = { ...rest, schema: 1, generator: "@tutors/tutors@5.3.0", website: "@tutors/tutors-lite@5.3.0", deno: "2.9.6" };
          refusal = "";
          try {
            moved = bundleFromRelease(bundle, parseReleaseManifest(JSON.stringify(denoEra)));
          } catch (error) {
            refusal = (error as Error).message;
          }
        });
        Then("the manifest bot says {string}", (_, words: string) => {
          expect(moved).toBeNull();
          expect(refusal).toContain(words);
        });
      });
    },
  );

  /** A Studio checkout whose four version files are copies of this repository's, at `version`. */
  const versionCheckout = (_: unknown, version: string) => {
    const dir = temporary();
    const current = (JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version;
    for (const file of VERSION_FILES) {
      mkdirSync(join(dir, file, ".."), { recursive: true });
      const text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
      const at =
        file === "src-tauri/Cargo.lock"
          ? text.replace(`name = "tutors-studio"\nversion = "${current}"`, `name = "tutors-studio"\nversion = "${version}"`)
          : file === "src-tauri/Cargo.toml"
            ? text.replace(`version = "${current}"`, `version = "${version}"`)
            : text.replace(`"version": "${current}"`, `"version": "${version}"`);
      writeFileSync(join(dir, file), at);
    }
  };

  Rule(
    "When the manifest bot moves tutors-bundle.json to a newer Tutors release, the manifest bot shall raise Studio's patch version in every file that names it, in the same pull request.",
    ({ RuleScenario }) => {
      let raised = "";
      RuleScenario("Tutors 18.1.0 makes Studio 1.0.2", ({ Given, When, Then }) => {
        Given("a Studio checkout at version {string}", versionCheckout);
        When("the manifest bot raises Studio's version", () => void (raised = raiseVersion(root)));
        Then("package.json, tauri.conf.json, Cargo.toml and Cargo.lock name Studio {string}", (_, version: string) => {
          expect(raised).toBe(version);
          const read = (file: string) => readFileSync(join(root, file), "utf8");
          expect((JSON.parse(read("package.json")) as { version: string }).version).toBe(version);
          expect((JSON.parse(read("src-tauri/tauri.conf.json")) as { version: string }).version).toBe(version);
          expect(read("src-tauri/Cargo.toml")).toMatch(new RegExp(`^version = "${version}"$`, "m"));
          expect(read("src-tauri/Cargo.lock")).toContain(`name = "tutors-studio"\nversion = "${version}"`);
        });
      });
      RuleScenario("A Beta becomes its own final version", ({ Then }) => {
        Then("the version after {string} is {string}", (_, from: string, to: string) => expect(nextPatch(from)).toBe(to));
      });
    },
  );

  Rule("When every check on the manifest bot's pull request has passed and none is running or failed, the bot shall merge it.", ({ RuleScenario }) => {
    let checks: CheckRun[] = [];
    const allPassed = () => void (checks = [...REQUIRED_CHECKS, "Install and open (Windows setup)"].map((name) => ({ name, status: "completed", conclusion: "success" })));
    const but = (change: (check: CheckRun) => CheckRun | null) => (_: unknown, name: string) => {
      allPassed();
      checks = checks.flatMap((check) => (check.name === name ? (change(check) ?? []) : [check]));
    };
    const shall = (_: unknown, words: string) => expect(verdict(checks)).toBe(words);
    RuleScenario("Every check passed", ({ Given, Then }) => {
      Given("the bot's pull request with every required check passed", allPassed);
      Then("the bot shall {string}", shall);
    });
    RuleScenario("The installers are still being checked", ({ Given, Then }) => {
      Given(
        "the bot's pull request with every required check passed but {string} still running",
        but((check) => ({ ...check, status: "in_progress", conclusion: null })),
      );
      Then("the bot shall {string}", shall);
    });
    RuleScenario("A required check hasn't started", ({ Given, Then }) => {
      Given(
        "the bot's pull request with every required check passed but {string} missing",
        but(() => null),
      );
      Then("the bot shall {string}", shall);
    });
    RuleScenario("A check failed", ({ Given, Then }) => {
      Given(
        "the bot's pull request with every required check passed but {string} failed",
        but((check) => ({ ...check, conclusion: "failure" })),
      );
      Then("the bot shall {string}", shall);
    });
  });

  Rule("When the bot merges its pull request, the bot shall tag the merge with Studio's new version, so that the release workflow drafts that release.", ({ RuleScenario }) => {
    RuleScenario("Studio 1.0.2 is tagged", ({ Given, Then }) => {
      Given("a Studio checkout at version {string}", versionCheckout);
      Then("the bot tags the merge {string}, the tag the release workflow takes for that version", (_, tag: string) => {
        const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
        expect(tagFor(version)).toBe(tag);
        const release = readFileSync(".github/workflows/release.yml", "utf8");
        expect(release).toContain('tags: ["v*"]');
        expect(readFileSync(".github/workflows/bot-release.yml", "utf8")).toContain('tag="v$version"');
      });
    });
  });
});
