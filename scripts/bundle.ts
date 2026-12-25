// The Tutors inside Studio, from one file (ADR 0043, STU-0171 to STU-0173; on Node since ADR 0085). tutors-bundle.json
// names the Tutors release, the npm `tutors` program and the Node it runs on; the pins in src/domain/bundle.ts,
// src-tauri/src/bundle.rs, tools/main.ts and package.json are written from it, and every part the build downloads is
// checked against the SHA-256 it gives.
//
//   pnpm bundle pins            write the pins
//   pnpm bundle pins --check    fail if a pin differs from tutors-bundle.json
//   pnpm bundle fetch           download each part and check its SHA-256
//   pnpm bundle bump --release <tutors-release.json URL or file>  move the manifest and its pins to a newer Tutors
//                               release, with the reader file it carries (the manifest bot, ADR 0069, STU-0570)
//   pnpm bundle bump <tag> <commit> <program version> <node>  the same for a release with no tutors-release.json (ADR 0055)
//   pnpm bundle cli             bundle Studio's command line (src/headless.ts) into tools/studio.mjs
//   pnpm bundle tools [target]  build the Tutors tools program, with Studio's command line, from the npm `tutors`
//                               package the manifest pins, as a Node single executable of the Node it pins, into
//                               src-tauri/binaries (ADR 0085; universal-apple-darwin also needs lipo)
//   pnpm bundle reader [folder] install the reader into src-tauri/resources/reader: the release's own reader file
//                               when the manifest names one (ADR 0069); else built in a tutors-mono-repo checkout at
//                               "reader.commit", fetched into .cache/ first with no folder (ADR 0066)
//   pnpm bundle guide           build the Studio guide (guide/) with the pinned Tutors program into src-tauri/resources/guide,
//                               the course the Tutors inside Studio lists on its home page (ADR 0078)
//   pnpm bundle cards [file or URL]  carry the release harness's latest harvest of catalogue.tutors.dev inside Studio
//                               (ADR 0080, STU-0508): checked as a card catalogue, then written over the bundled cards
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { build } from "esbuild";
import { BUNDLED_CARDS } from "../src/adapters/tutors-cards/bundled/bundled-tutors-cards.ts";
import { CARRIED_CONTENT } from "../src/adapters/tutors-content/node/node-tutors-content.ts";
import { withoutCredentials } from "../src/domain/credentials.ts";
import { readCardContent, readTutorsCards, TUTORS_CARDS_URL } from "../src/domain/tutors-cards.ts";

/** A file the build downloads into the app, such as the static reader. */
export interface BundlePart {
  name: string;
  url: string;
  sha256: string;
  /** Where it goes, from the repository root. */
  file: string;
}

export interface Bundle {
  /** The tutors-mono-repo release inside: "18.0.0". */
  tutors: string;
  /** The npm Tutors program Studio builds and checks courses with: "tutors@5.4.0" (ADR 0085). */
  program: string;
  /** The Node the Tutors tools program is made of: "26.13.0". */
  node: string;
  /**
   * The commit of tutors-mono-repo the release was made from: the reader inside Studio (ADR 0045) is built from it
   * where the manifest names no reader part; with a reader part, the release's own reader file is installed instead
   * (ADR 0069), stamped with this commit.
   */
  reader: { repository: string; commit: string };
  parts: BundlePart[];
}

export const MANIFEST = "tutors-bundle.json";
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
/** The npm Tutors program at one version: "tutors@5.4.0". */
const PROGRAM = /^tutors@\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/** The version of the Tutors program a manifest names: "5.4.0". */
export const programVersion = (bundle: Pick<Bundle, "program">) => bundle.program.slice("tutors@".length);

/** The manifest, or the first thing wrong with it. */
export function parseBundle(text: string): Bundle {
  const bundle = JSON.parse(text) as Bundle;
  const wrong = (what: string) => {
    throw new Error(`${MANIFEST}: ${what}`);
  };
  if (!SEMVER.test(bundle.tutors ?? "")) wrong(`"tutors" must be a Tutors release such as "18.0.0"`);
  if (!PROGRAM.test(bundle.program ?? "")) wrong(`"program" must be the npm Tutors program at a version, such as "tutors@5.4.0"`);
  if (!SEMVER.test(bundle.node ?? "")) wrong(`"node" must be a Node version such as "26.13.0"`);
  if (!/^[\w.-]+\/[\w.-]+$/.test(bundle.reader?.repository ?? "") || !/^[0-9a-f]{40}$/.test(bundle.reader?.commit ?? ""))
    wrong(`"reader" must name a repository ("owner/name") and a full commit to build the reader from`);
  if (!Array.isArray(bundle.parts)) wrong(`"parts" must be a list`);
  for (const part of bundle.parts) {
    if (!part.name || !/^https:\/\//.test(part.url ?? "")) wrong(`part "${part.name ?? "?"}" needs a name and an https url`);
    if (!/^[0-9a-f]{64}$/.test(part.sha256 ?? "")) wrong(`part "${part.name}" needs the SHA-256 of its file, 64 hex digits`);
    if (!part.file || part.file.includes("..")) wrong(`part "${part.name}" needs a file inside the repository`);
  }
  return bundle;
}

/** A tutors-mono-repo release as the manifest bot reads it from its tag: its version, commit, Tutors program version and Node. */
export interface TutorsRelease {
  tutors: string;
  commit: string;
  /** The npm `tutors` version on the tag: "5.4.0". */
  program: string;
  /** The Node on the tag (.nvmrc): "26.13.0". */
  node: string;
}

const newer = (a: string, b: string) => {
  const parts = (version: string) => version.split("-")[0].split(".").map(Number);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

/**
 * The manifest moved to a newer Tutors release (STU-0220): the release, the commit the reader is built from, and
 * the Tutors program and Node on its tag. Null when the release is not newer.
 */
export function bumpBundle(bundle: Bundle, release: TutorsRelease): Bundle | null {
  const tutors = release.tutors.replace(/^v/, "");
  if (!newer(tutors, bundle.tutors)) return null;
  return parseBundle(
    JSON.stringify({
      ...bundle,
      tutors,
      program: `tutors@${release.program}`,
      node: release.node.replace(/^v/, ""),
      reader: { ...bundle.reader, commit: release.commit },
    }),
  );
}

interface ReleaseManifestCommon {
  tutors: string;
  tag: string;
  commit: string;
  repository: string;
  prerelease: boolean;
  parts: { name: string; asset: string; target?: string; url: string; sha256: string }[];
}

/**
 * The release manifest each tutors-mono-repo release carries, tutors-release.json (tutors-sdk/tutors-mono-repo#622,
 * ADR 0069): the Tutors version, the commit it was built from, its tools, and its files with their SHA-256. The
 * manifest bot reads it from the release's own download URL. Schema 2 (Tutors 18.0 on, tutors-sdk/tutors-mono-repo#641)
 * names the npm Tutors program and its Node; schema 1 named JSR packages and Deno, which this Studio no longer runs.
 */
export type TutorsReleaseManifest =
  (ReleaseManifestCommon & { schema: 2; program: string; node: string }) | (ReleaseManifestCommon & { schema: 1; generator: string; website: string; deno: string });

/** The part of a Tutors release Studio carries: the reader's static build (ADR 0045). */
export const READER_PART = "reader";

/** Where a downloaded release file waits before Studio unpacks it (ignored by git). */
export const PARTS_FOLDER = ".cache/parts";

/** A release manifest, or the first thing wrong with it (STU-0321). Reads schema 2 and, for what it says, schema 1. */
export function parseReleaseManifest(text: string): TutorsReleaseManifest {
  const release = JSON.parse(text) as TutorsReleaseManifest;
  const wrong = (what: string) => {
    throw new Error(`tutors-release.json: ${what}`);
  };
  if (release.schema !== 1 && release.schema !== 2) wrong(`schema ${String((release as { schema: unknown }).schema)} is not one this Studio reads (1 or 2)`);
  if (!SEMVER.test(release.tutors ?? "")) wrong(`"tutors" must be a Tutors release such as "18.0.0"`);
  if (!/^[0-9a-f]{40}$/.test(release.commit ?? "")) wrong(`"commit" must be a full commit`);
  if (!/^[\w.-]+\/[\w.-]+$/.test(release.repository ?? "")) wrong(`"repository" must be "owner/name"`);
  if (release.schema === 2) {
    if (!PROGRAM.test(release.program ?? "")) wrong(`"program" must be the npm Tutors program at a version, such as "tutors@5.4.0"`);
    if (!SEMVER.test(release.node ?? "")) wrong(`"node" must be a Node version such as "26.13.0"`);
  }
  if (!Array.isArray(release.parts)) wrong(`"parts" must be a list`);
  for (const part of release.parts) {
    if (!part.name || !/^[\w.-]+$/.test(part.asset ?? "") || !/^https:\/\//.test(part.url ?? "")) wrong(`part "${part.name ?? "?"}" needs a name, a file name and an https url`);
    if (!/^[0-9a-f]{64}$/.test(part.sha256 ?? "")) wrong(`part "${part.name}" needs the SHA-256 of its file, 64 hex digits`);
  }
  return release;
}

/** What the manifest bot says of a newer release whose tutors-release.json is schema 1 (STU-0571). */
export const denoEraRelease = (tutors: string) =>
  `Tutors ${tutors} names JSR packages and Deno (tutors-release.json schema 1), which this Studio no longer runs, so ${MANIFEST} stays as it is. Studio carries Tutors 18.0 and later, whose releases name the npm Tutors program and Node (schema 2).`;

/**
 * The manifest moved to a Tutors release from its release manifest (STU-0321, STU-0570): its version, its Tutors
 * program and Node, the commit it was made from, and the release's reader file with its SHA-256 as the reader part.
 * Null when the release is not newer, or is a prerelease (Studio carries final releases). Throws for a newer release
 * of schema 1 (STU-0571).
 */
export function bundleFromRelease(bundle: Bundle, release: TutorsReleaseManifest): Bundle | null {
  if (release.prerelease || !newer(release.tutors, bundle.tutors)) return null;
  if (release.schema !== 2) throw new Error(denoEraRelease(release.tutors));
  const reader = release.parts.find((part) => part.name === READER_PART);
  const parts = bundle.parts.filter((part) => part.name !== READER_PART);
  if (reader) parts.push({ name: READER_PART, url: reader.url, sha256: reader.sha256, file: `${PARTS_FOLDER}/${reader.asset}` });
  return parseBundle(
    JSON.stringify({
      tutors: release.tutors,
      program: release.program,
      node: release.node,
      reader: { repository: release.repository, commit: release.commit },
      parts,
    }),
  );
}

export const readBundle = (root = ".") => parseBundle(readFileSync(join(root, MANIFEST), "utf8"));

const HEADER = `Written by \`pnpm bundle pins\` from ${MANIFEST}. Change that file, not this one.`;

/** Each pin file, by its path from the repository root, as \`pnpm bundle pins\` writes it. package.json is pinned on its own (packagePin). */
export function pinsFor(bundle: Bundle): Record<string, string> {
  return {
    "src/domain/bundle.ts": `// ${HEADER}

/** The Tutors release inside this Studio. */
export const TUTORS_RELEASE = ${JSON.stringify(bundle.tutors)};
/** The npm Tutors program Studio builds and checks courses with (ADR 0085). */
export const TUTORS_PROGRAM = ${JSON.stringify(bundle.program)};
/** The Node the Tutors tools program is made of. */
export const NODE_VERSION = ${JSON.stringify(bundle.node)};
`,
    "src-tauri/src/bundle.rs": `//! ${HEADER}

/// The npm Tutors program Studio may run with npx when it carries no Tutors tools (ADR 0085).
pub const PROGRAM: &str = ${JSON.stringify(bundle.program)};
`,
    "tools/main.ts": `// ${HEADER}
//
// The Tutors tools program bundled beside Studio (ADRs 0044, 0085): the npm Tutors program, which builds a course
// for the reader or as a website and checks it, with Studio's own command line, made into one Node single executable
// so a lecturer needs no Node. \`pnpm bundle tools\` bundles this file with the \`tutors\` package package.json pins
// (the release's own program) and Studio's command line (src/headless.ts), which the installed \`tutors-studio\`
// command runs as \`studio\` (ADR 0053). Every other command is the Tutors program's: build, website, validate.
import process from "node:process";
import { runTutors } from "tutors";

const command = process.argv[2];
if (command === "studio") {
  // Studio's command line reads process.argv after the program's own name.
  process.argv.splice(2, 1);
  await import("../src/headless.ts");
} else if (command === "--version") {
  console.log(${JSON.stringify(`tutors-tools: Tutors ${bundle.tutors}, ${bundle.program} on Node ${bundle.node}, from ${bundle.reader.repository}@${bundle.reader.commit.slice(0, 7)}`)});
} else {
  process.exitCode = await runTutors(process.argv.slice(2));
}
`,
  };
}

/** package.json with the \`tutors\` devDependency at the version the manifest pins, exactly (ADR 0085). */
export function packagePin(packageJson: string, bundle: Bundle): string {
  const pkg = JSON.parse(packageJson) as { devDependencies?: Record<string, string> };
  pkg.devDependencies = { ...pkg.devDependencies, tutors: programVersion(bundle) };
  pkg.devDependencies = Object.fromEntries(Object.entries(pkg.devDependencies).sort(([a], [b]) => a.localeCompare(b)));
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

/** Studio's command line as one file (ADR 0053), for running it with Node outside the tools program. */
export const STUDIO_CLI = "tools/studio.mjs";

/** Lets a package compiled into an ES module still call require() for Node's own modules. */
const REQUIRE_BANNER = 'import { createRequire as studioRequire } from "node:module"; const require = studioRequire(import.meta.url);';

/**
 * Bundles src/headless.ts, with every package it uses, into one ES module that Node runs: Studio's command line.
 * Studio's version is written in, as \`pnpm headless\` reads it.
 */
export async function bundleStudioCli(outfile = STUDIO_CLI, root = "."): Promise<void> {
  await bundleScript(join(root, "src/headless.ts"), outfile, root);
}

/** One ES module with every package compiled in, for Node 22 and later. */
async function bundleScript(entry: string, outfile: string, root = "."): Promise<void> {
  const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile,
    logLevel: "warning",
    legalComments: "none",
    define: { "process.env.npm_package_version": JSON.stringify(version) },
    banner: { js: REQUIRE_BANNER },
  });
}

/** The name Tauri gives the tools program for a target: "src-tauri/binaries/tutors-tools-x86_64-pc-windows-msvc.exe". */
export const toolsFile = (target: string) => `src-tauri/binaries/tutors-tools-${target}${target.includes("windows") ? ".exe" : ""}`;

/** Tauri's target for one Mac app that runs on Apple silicon and Intel, and the two it is made of. */
export const UNIVERSAL_MAC = "universal-apple-darwin";
export const MAC_TARGETS = ["aarch64-apple-darwin", "x86_64-apple-darwin"];

/** This computer's Rust target, which Tauri looks for in a sidecar's name. */
const hostTarget = () => /host: (\S+)/.exec(execFileSync("rustc", ["-vV"], { encoding: "utf8" }))?.[1] ?? "";

/** Node's name for each target the tools program is built for (nodejs.org/dist). */
export const NODE_PLATFORMS: Record<string, string> = {
  "x86_64-pc-windows-msvc": "win-x64",
  "aarch64-pc-windows-msvc": "win-arm64",
  "aarch64-apple-darwin": "darwin-arm64",
  "x86_64-apple-darwin": "darwin-x64",
  "x86_64-unknown-linux-gnu": "linux-x64",
  "aarch64-unknown-linux-gnu": "linux-arm64",
};

/** The file of nodejs.org/dist/v<node>/ that holds a target's Node, as SHASUMS256.txt names it. */
export function nodeDownload(target: string, node: string): { file: string; member: string | null } {
  const platform = NODE_PLATFORMS[target];
  if (!platform) throw new Error(`There is no Node for ${target}: the tools program is built for ${Object.keys(NODE_PLATFORMS).join(", ")}`);
  if (platform.startsWith("win-")) return { file: `${platform}/node.exe`, member: null };
  return { file: `node-v${node}-${platform}.tar.gz`, member: `node-v${node}-${platform}/bin/node` };
}

/** The SHA-256 SHASUMS256.txt gives for one file, or null when it doesn't list it. */
export function shaFromSums(sums: string, file: string): string | null {
  return (
    sums
      .split("\n")
      .find((line) => line.trim().endsWith(`  ${file}`))
      ?.split(/\s+/)[0] ?? null
  );
}

/**
 * The official Node the manifest pins, for one target, from nodejs.org, checked against that release's SHASUMS256.txt
 * and kept in .cache/node/ (STU-0567): the program a Node single executable for that target is made from.
 */
export async function officialNode(target: string, node: string, root = ".", get: typeof fetch = fetch): Promise<string> {
  const { file, member } = nodeDownload(target, node);
  const folder = join(root, ".cache", "node", `${node}-${target}`);
  const program = join(folder, member === null ? "node.exe" : "node");
  if (existsSync(program)) return program;
  const base = `https://nodejs.org/dist/v${node}`;
  const download = async (url: string) => {
    const response = await get(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
  const expected = shaFromSums(new TextDecoder().decode(await download(`${base}/SHASUMS256.txt`)), file);
  if (expected === null) throw new Error(`${file} is not in ${base}/SHASUMS256.txt`);
  const bytes = await download(`${base}/${file}`);
  if (sha256(bytes) !== expected) throw new Error(`${base}/${file} has SHA-256 ${sha256(bytes)}, but SHASUMS256.txt says ${expected}`);
  mkdirSync(folder, { recursive: true });
  if (member === null) writeFileSync(program, bytes);
  else {
    const archive = join(folder, "node.tar.gz");
    writeFileSync(archive, bytes);
    writeFileSync(program, execFileSync("tar", ["-xzOf", relative(folder, archive), member], { cwd: folder, maxBuffer: 512 * 1024 * 1024 }));
    rmSync(archive);
  }
  chmodSync(program, 0o755);
  return program;
}

/** Where `pnpm bundle tools` bundles tools/main.ts before it becomes a program (ignored by git). */
export const TOOLS_SCRIPT = ".cache/tools/tutors-tools.mjs";

/**
 * Bundles tools/main.ts with the pinned Tutors program and Studio's command line into one ES module (STU-0567), the
 * main script of the tools program: a single executable's main script can import only Node's own modules.
 */
export async function bundleTools(bundle: Bundle, root = "."): Promise<string> {
  const installed = join(root, "node_modules", "tutors", "package.json");
  const version = existsSync(installed) ? (JSON.parse(readFileSync(installed, "utf8")) as { version: string }).version : null;
  if (version !== programVersion(bundle))
    throw new Error(`${MANIFEST} pins ${bundle.program}, but node_modules has ${version === null ? "no tutors" : `tutors@${version}`}: run pnpm install`);
  const outfile = join(root, TOOLS_SCRIPT);
  mkdirSync(dirname(outfile), { recursive: true });
  await bundleScript(join(root, "tools/main.ts"), outfile, root);
  return outfile;
}

/**
 * Makes the tools program for one target (ADR 0085): the bundled script inside that target's official Node, with
 * Node's own single executable applications (\`node --build-sea\`, Node 25.5 and later running the build). A macOS
 * program is signed ad hoc after, since writing the script in breaks Node's signature.
 */
export async function buildToolsProgram(bundle: Bundle, script: string, target: string, root = "."): Promise<string> {
  const node = await officialNode(target, bundle.node, root);
  const output = resolve(root, toolsFile(target));
  mkdirSync(dirname(output), { recursive: true });
  const work = join(root, ".cache", "tools");
  const config = join(work, `sea-${target}.json`);
  writeFileSync(
    config,
    JSON.stringify(
      {
        main: resolve(script),
        mainFormat: "module",
        executable: resolve(node),
        output,
        disableExperimentalSEAWarning: true,
        // A code cache fits only the platform that made it; the program starts quickly without one.
        useCodeCache: false,
        useSnapshot: false,
      },
      null,
      2,
    ),
  );
  execFileSync(process.execPath, ["--build-sea", resolve(config)], { stdio: "inherit" });
  if (target.includes("apple-darwin") && process.platform === "darwin") execFileSync("codesign", ["--sign", "-", "--force", output], { stdio: "inherit" });
  return output;
}

/** Where the reader's static files go for the installer (src-tauri/tauri.reader.conf.json). */
export const READER_FOLDER = "src-tauri/resources/reader";

/** Where the Studio guide's build goes for the installer (src-tauri/tauri.reader.conf.json, ADR 0078). */
export const GUIDE_BUILD = "src-tauri/resources/guide";

/**
 * Where `pnpm bundle guide` builds a copy of guide/, so the course folder itself gains no build output: a folder of
 * the system's temporary folder with no dot in its name. The generator 5.3.0 takes a lab step's name from the
 * first dot of its whole path, so a dotted folder such as .cache/ breaks every lab step's address.
 */
const guideCopy = () => join(tmpdir(), "tutors-studio-guide-build");

/** Whether every lab step in a built course has its address inside its lab: the lab's own, then the step's name. */
export function stepsInPlace(tutorsJson: string): boolean {
  type Lo = { type?: string; route?: string; id?: string; los?: Lo[] };
  const fine = (lo: Lo): boolean =>
    (lo.type !== "lab" || (lo.los ?? []).every((step) => !/[/.]/.test(step.id ?? "/") && step.route === `${lo.route}/${step.id}`)) && (lo.los ?? []).every(fine);
  return fine(JSON.parse(tutorsJson) as Lo);
}

/** The pinned Tutors program's command line in Studio's node_modules (package.json pins it, ADR 0085). */
export const tutorsBin = (root = ".") => resolve(root, "node_modules", "tutors", "dist", "bin.mjs");

/** Runs the pinned Tutors program with this Node, in `cwd`; throws unless node_modules holds the pinned version. */
export function runTutorsProgram(bundle: Bundle, args: string[], cwd: string, root = "."): void {
  const installed = join(root, "node_modules", "tutors", "package.json");
  const version = existsSync(installed) ? (JSON.parse(readFileSync(installed, "utf8")) as { version: string }).version : null;
  if (version !== programVersion(bundle))
    throw new Error(`${MANIFEST} pins ${bundle.program}, but node_modules has ${version === null ? "no tutors" : `tutors@${version}`}: run pnpm install`);
  execFileSync(process.execPath, [tutorsBin(root), ...args], { cwd, stdio: "inherit" });
}

/** Builds guide/ with the Tutors program the manifest pins, from a copy, into GUIDE_BUILD. */
export function buildGuide(bundle: Bundle, root = "."): void {
  const copy = guideCopy();
  if (/[\\/][^\\/]*\.[^\\/]*$|[\\/][^\\/]*\.[^\\/]*[\\/]/.test(copy))
    throw new Error(`The guide must be built in a folder with no dot in its path, not ${copy}: set TMPDIR to one.`);
  rmSync(copy, { recursive: true, force: true });
  cpSync(join(root, "guide"), copy, { recursive: true, filter: (from) => !/[\\/](json|html)$/.test(from) });
  runTutorsProgram(bundle, ["build"], copy, root);
  if (!existsSync(join(copy, "json", "tutors.json"))) throw new Error(`The guide built without its tutors.json: ${copy}/json`);
  if (!stepsInPlace(readFileSync(join(copy, "json", "tutors.json"), "utf8")))
    throw new Error("The guide built with lab steps outside the course: build it in a folder with no dot in its path.");
  rmSync(join(root, GUIDE_BUILD), { recursive: true, force: true });
  cpSync(join(copy, "json"), join(root, GUIDE_BUILD), { recursive: true });
  rmSync(copy, { recursive: true, force: true });
}

/** The file in READER_FOLDER that names the commit the reader there was built from. */
export const READER_STAMP = ".studio-reader-commit";

/**
 * Whether the reader inside Studio is built for `pnpm tauri dev` (STU-0313): missing, built from another commit
 * than the manifest pins (or before the stamp existed), or ready.
 */
export function readerState(root = "."): "missing" | "stale" | "ready" {
  const folder = join(root, READER_FOLDER);
  if (!existsSync(join(folder, "200.html"))) return "missing";
  try {
    return readFileSync(join(folder, READER_STAMP), "utf8").trim() === readBundle(root).reader.commit ? "ready" : "stale";
  } catch {
    return "stale";
  }
}

/** Whether the guide's build is there and no older than every file of guide/, so `pnpm tauri` knows to build it (STU-0467). */
export function guideState(root = "."): "missing" | "stale" | "ready" {
  const built = join(root, GUIDE_BUILD, "tutors.json");
  if (!existsSync(built)) return "missing";
  const newest = (dir: string): number =>
    readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.name !== "json" && entry.name !== "html")
      .reduce((latest, entry) => Math.max(latest, entry.isDirectory() ? newest(join(dir, entry.name)) : statSync(join(dir, entry.name)).mtimeMs), 0);
  return newest(join(root, "guide")) > statSync(built).mtimeMs ? "stale" : "ready";
}

/** Where `pnpm bundle reader` with no checkout keeps tutors-mono-repo at the pinned commit (ignored by git). */
export const PINNED_CHECKOUT = ".cache/tutors-mono-repo";

/** tutors-mono-repo at the commit the manifest builds from, fetched into PINNED_CHECKOUT the first time. */
function pinnedCheckout(bundle: Bundle): string {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: PINNED_CHECKOUT, stdio: "inherit" });
  if (!existsSync(join(PINNED_CHECKOUT, ".git"))) {
    mkdirSync(dirname(PINNED_CHECKOUT), { recursive: true });
    execFileSync("git", ["clone", "--filter=blob:none", "--no-checkout", `https://github.com/${bundle.reader.repository}.git`, PINNED_CHECKOUT], { stdio: "inherit" });
  } else git("fetch", "--quiet", "origin");
  git("checkout", "--quiet", "--force", bundle.reader.commit);
  return PINNED_CHECKOUT;
}

/** Throws unless the tutors-mono-repo checkout in \`folder\` is at the commit the manifest builds from. */
export function checkoutAtPin(folder: string | undefined, bundle: Bundle, command: string): string {
  if (!folder) throw new Error(`Name the tutors-mono-repo checkout: pnpm bundle ${command} <folder>`);
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: folder, encoding: "utf8" }).trim();
  if (head !== bundle.reader.commit) throw new Error(`${folder} is at ${head}, but ${MANIFEST} builds Tutors from ${bundle.reader.commit}`);
  return folder;
}

/** Whether `have` (a Node version, "v24.19.0") meets a ">=X.Y.Z" engines range. Ranges of other shapes pass. Pure. */
export function nodeMeets(have: string, wanted: string): boolean {
  const floor = /^>=\s*(\d+)\.(\d+)\.(\d+)$/.exec(wanted.trim());
  if (!floor) return true;
  const got = have.replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((got[i] ?? 0) !== Number(floor[i + 1])) return (got[i] ?? 0) > Number(floor[i + 1]);
  return true;
}

/**
 * Why this computer's Node can't build the reader in a tutors-mono-repo checkout (STU-0324), or null when it
 * can: the checkout's package.json names the Node it needs in `engines`.
 */
export function nodeProblem(checkout: string, have = process.version): string | null {
  let wanted: string | undefined;
  try {
    wanted = (JSON.parse(readFileSync(join(checkout, "package.json"), "utf8")) as { engines?: { node?: string } }).engines?.node;
  } catch {
    return null;
  }
  if (wanted === undefined || nodeMeets(have, wanted)) return null;
  const major = /(\d+)/.exec(wanted)?.[1] ?? "";
  return `Tutors needs Node ${wanted.replace(/^>=\s*/, "")} or later to build its reader, and this computer has Node ${have.replace(/^v/, "")}. Install Node ${major} (for example \`nvm install ${major}\` or \`fnm install ${major}\`), then run pnpm bundle reader again.`;
}

/** The pin files that differ from what the manifest says, package.json's `tutors` among them. */
export function stalePins(root = "."): string[] {
  const bundle = readBundle(root);
  const stale = Object.entries(pinsFor(bundle))
    .filter(([path, text]) => {
      try {
        // A Windows checkout may turn LF into CRLF; the pins are the same either way.
        return readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n") !== text;
      } catch {
        return true;
      }
    })
    .map(([path]) => path);
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { devDependencies?: Record<string, string> };
    if (pkg.devDependencies?.tutors !== programVersion(bundle)) stale.push("package.json");
  } catch {
    stale.push("package.json");
  }
  return stale;
}

/** Writes every pin from the manifest, package.json's `tutors` devDependency included. */
export function writePins(bundle: Bundle, root = "."): void {
  for (const [path, text] of Object.entries(pinsFor(bundle))) writeFileSync(join(root, path), text);
  const pkg = join(root, "package.json");
  if (existsSync(pkg)) writeFileSync(pkg, packagePin(readFileSync(pkg, "utf8"), bundle));
}

export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** Why a downloaded part can't go into the app, or null when it matches. */
export function partProblem(part: BundlePart, bytes: Uint8Array): string | null {
  const got = sha256(bytes);
  return got === part.sha256 ? null : `${part.name} (${part.url}) has SHA-256 ${got}, but ${MANIFEST} says ${part.sha256}`;
}

/** Downloads every part and writes it only if its SHA-256 matches. Throws, naming each part that doesn't. */
export async function fetchParts(bundle: Bundle, root = ".", get: typeof fetch = fetch): Promise<string[]> {
  const problems: string[] = [];
  const written: string[] = [];
  for (const part of bundle.parts) {
    const response = await get(part.url);
    if (!response.ok) {
      problems.push(`${part.name} (${part.url}) answered ${response.status}`);
      continue;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const problem = partProblem(part, bytes);
    if (problem) {
      problems.push(problem);
      continue;
    }
    mkdirSync(dirname(join(root, part.file)), { recursive: true });
    writeFileSync(join(root, part.file), bytes);
    written.push(part.file);
  }
  if (problems.length > 0) throw new Error(`The bundle can't be built:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  return written;
}

/**
 * Installs the reader the manifest's Tutors release carries (STU-0322): downloads the reader part, refuses it
 * unless its SHA-256 matches (STU-0323), unpacks it, and puts its static files in READER_FOLDER with the
 * stamp naming the release's commit. Builds nothing. The folder it unpacks, or one folder inside it, must hold
 * the reader's fallback page.
 */
export async function installReader(bundle: Bundle, root = ".", get: typeof fetch = fetch): Promise<string> {
  const part = bundle.parts.find((one) => one.name === READER_PART);
  if (!part) throw new Error(`${MANIFEST} names no reader file from a Tutors release`);
  await fetchParts({ ...bundle, parts: [part] }, root, get);
  const unpacked = join(root, ".cache", "reader-unpacked");
  rmSync(unpacked, { recursive: true, force: true });
  mkdirSync(unpacked, { recursive: true });
  // Relative paths, run in the folder: a Windows path's drive letter reads as a remote host to some tars.
  execFileSync("tar", ["-xzf", relative(unpacked, join(root, part.file))], { cwd: unpacked, stdio: "inherit" });
  const inside = readdirSync(unpacked, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const built = existsSync(join(unpacked, "200.html")) ? unpacked : inside.length === 1 ? join(unpacked, inside[0].name) : unpacked;
  if (!existsSync(join(built, "200.html"))) throw new Error(`${part.url} holds no reader: there is no 200.html in it`);
  rmSync(join(root, READER_FOLDER), { recursive: true, force: true });
  cpSync(built, join(root, READER_FOLDER), { recursive: true });
  writeFileSync(join(root, READER_FOLDER, READER_STAMP), `${bundle.reader.commit}\n`);
  rmSync(unpacked, { recursive: true, force: true });
  return part.url;
}

/**
 * Carries a harvest of the Tutors catalogue inside Studio (ADR 0080, STU-0508): the release harness's weekly file,
 * or another file or address, written over the bundled cards as it came, once it reads as a card catalogue with
 * courses in it. Each course's content (ADR 0081, STU-0517), `content/<id>.json` beside the cards, is carried too,
 * when it reads as card content, with any credentials its pages print put out (STU-0602); a course whose content isn't
 * there is counted, and its cards say so when added.
 * Returns how many course cards it holds, how many courses' content it carries, and whether either changed.
 */
export async function bundleCards(
  from = TUTORS_CARDS_URL,
  root = ".",
  get: (url: string) => Promise<Response> = fetch,
): Promise<{ courses: number; contents: number; changed: boolean }> {
  const remote = /^https:\/\//.test(from);
  const readText = async (where: string): Promise<string | null> => {
    if (remote) {
      const response = await get(where);
      return response.ok ? response.text() : null;
    }
    return existsSync(where) ? readFileSync(where, "utf8") : null;
  };
  const text = await readText(from);
  if (text === null) throw new Error(`Couldn't download the Tutors cards from ${from}.`);
  const read = readTutorsCards(text);
  if (!read.ok) throw new Error(`${from}: ${read.problem}`);
  if (read.cards.courses.length === 0) throw new Error(`${from} holds no course cards, so Studio keeps the cards it carries.`);
  const file = join(root, BUNDLED_CARDS);
  let changed = !existsSync(file) || readFileSync(file, "utf8") !== text;
  if (changed) writeFileSync(file, text);

  const base = remote ? from.slice(0, from.lastIndexOf("/")) : dirname(from);
  const folder = join(root, CARRIED_CONTENT);
  mkdirSync(folder, { recursive: true });
  const kept = new Set<string>();
  for (const course of read.cards.courses) {
    const harvested = await readText(remote ? `${base}/content/${encodeURIComponent(course.id)}.json` : join(base, "content", `${course.id}.json`));
    if (harvested === null || !readCardContent(harvested).ok) continue;
    const got = withoutCredentials(harvested);
    const name = `${course.id}.json`;
    kept.add(name);
    const at = join(folder, name);
    if (!existsSync(at) || readFileSync(at, "utf8") !== got) {
      writeFileSync(at, got);
      changed = true;
    }
  }
  for (const name of readdirSync(folder))
    if (name.endsWith(".json") && !kept.has(name)) {
      rmSync(join(folder, name));
      changed = true;
    }
  return { courses: read.cards.courses.length, contents: kept.size, changed };
}

if (process.argv[1]?.endsWith("bundle.ts")) {
  const [command, flag, more] = process.argv.slice(2);
  try {
    if (command === "pins" && flag === "--check") {
      const stale = stalePins();
      if (stale.length > 0) throw new Error(`These pins differ from ${MANIFEST}; run pnpm bundle pins:\n${stale.map((p) => `  ${p}`).join("\n")}`);
      console.log(`The pins match ${MANIFEST}.`);
    } else if (command === "pins") {
      writePins(readBundle());
      console.log(`Wrote the pins from ${MANIFEST}.`);
    } else if (command === "cli") {
      await bundleStudioCli();
      console.log(`Bundled Studio's command line into ${STUDIO_CLI}.`);
    } else if (command === "tools") {
      // pnpm bundle tools [target]: from the npm Tutors program package.json pins, into the Node the manifest pins.
      const bundle = readBundle();
      const target = flag ?? hostTarget();
      const major = Number(process.versions.node.split(".")[0]);
      if (major < 25) throw new Error(`Making the Tutors tools program needs Node 25.5 or later (node --build-sea), and this computer runs Node ${process.versions.node}.`);
      await bundleStudioCli();
      const script = await bundleTools(bundle);
      if (target === UNIVERSAL_MAC) {
        // A universal Mac app carries one tools program for Apple silicon and Intel (P2): both, joined by lipo.
        // Tauri builds each architecture on its own first, and each looks for its own program, so all three stay.
        for (const one of MAC_TARGETS) await buildToolsProgram(bundle, script, one);
        execFileSync("lipo", ["-create", "-output", toolsFile(target), ...MAC_TARGETS.map(toolsFile)], { stdio: "inherit" });
      } else await buildToolsProgram(bundle, script, target);
      console.log(`Made ${toolsFile(target)}: ${bundle.program} on Node ${bundle.node}.`);
    } else if (command === "reader") {
      const bundle = readBundle();
      if (bundle.parts.some((part) => part.name === READER_PART)) {
        // A Tutors release carries its reader (ADR 0069): installed from it, checked by its SHA-256, nothing built.
        const from = await installReader(bundle);
        console.log(`Installed the reader of Tutors ${bundle.tutors} from ${from} into ${READER_FOLDER}.`);
        process.exit(0);
      }
      // With no checkout named, the pinned commit is fetched into .cache/ (ADR 0066), so `pnpm tauri dev` can carry the reader too.
      const mono = flag ?? pinnedCheckout(bundle);
      checkoutAtPin(mono, bundle, "reader");
      const oldNode = nodeProblem(mono);
      if (oldNode !== null) throw new Error(oldNode);
      const run = (args: string[], env: Record<string, string> = {}) =>
        execFileSync("pnpm", args, { cwd: mono, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });
      if (!existsSync(join(mono, ".env"))) cpSync(join(mono, ".env.example"), join(mono, ".env"));
      run(["install", "--frozen-lockfile"]);
      run(["--filter", "tutors-reader...", "build"], { SVELTEKIT_ADAPTER: "static", PUBLIC_ANON_MODE: "TRUE" });
      const built = join(mono, "apps", "reader", "build");
      if (!existsSync(join(built, "200.html"))) throw new Error(`The reader built without its fallback page: ${built}/200.html`);
      rmSync(READER_FOLDER, { recursive: true, force: true });
      cpSync(built, READER_FOLDER, { recursive: true });
      writeFileSync(join(READER_FOLDER, READER_STAMP), `${bundle.reader.commit}\n`);
      console.log(`Built the reader from ${bundle.reader.repository}@${bundle.reader.commit.slice(0, 7)} into ${READER_FOLDER}.`);
    } else if (command === "guide") {
      buildGuide(readBundle());
      console.log(`Built the Studio guide into ${GUIDE_BUILD}.`);
    } else if (command === "cards") {
      const { courses, contents, changed } = await bundleCards(flag);
      console.log(
        changed
          ? `Studio now carries ${courses} Tutors course cards in ${BUNDLED_CARDS}, and the content of ${contents} of those courses in ${CARRIED_CONTENT}.`
          : `Studio already carries these ${courses} Tutors course cards and the content of ${contents} of their courses.`,
      );
    } else if (command === "bump") {
      // pnpm bundle bump --release <tutors-release.json URL or file>: from a release's own manifest (ADR 0069).
      // pnpm bundle bump <tag> <commit> <tutors program version> <node>: a release without one (ADR 0055).
      const [tutors, commit, program, node] = process.argv.slice(3);
      const fromManifest = async (where: string) => parseReleaseManifest(/^https:\/\//.test(where) ? await (await fetch(where)).text() : readFileSync(where, "utf8"));
      const bumped = flag === "--release" ? bundleFromRelease(readBundle(), await fromManifest(more)) : bumpBundle(readBundle(), { tutors, commit, program, node });
      if (bumped === null) console.log(`${MANIFEST} already has Tutors ${readBundle().tutors} or newer.`);
      else {
        writeFileSync(MANIFEST, `${JSON.stringify(bumped, null, 2)}\n`);
        writePins(bumped);
        console.log(`Moved ${MANIFEST} and its pins to Tutors ${bumped.tutors}. Run pnpm install to bring ${bumped.program} into the lockfile.`);
      }
    } else if (command === "fetch") {
      const written = await fetchParts(readBundle());
      console.log(written.length === 0 ? "No parts to download." : `Downloaded and checked:\n${written.map((f) => `  ${f}`).join("\n")}`);
    } else {
      console.error(
        "Usage: pnpm bundle pins [--check] | fetch | bump --release <tutors-release.json> | bump <tag> <commit> <tutors version> <node> | cli | tools [target] | reader [<tutors-mono-repo checkout>] | guide | cards [<file or URL>]",
      );
      process.exit(2);
    }
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
