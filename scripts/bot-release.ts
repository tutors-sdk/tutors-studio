// The manifest bot's release (STU-0572 to STU-0574): a Tutors release becomes a Studio release with no one pressing
// anything but Publish on the draft (Leigh, 2026-12-13).
//
//   pnpm bot-release version           raise Studio's patch version in every file that names it (STU-0572)
//   pnpm bot-release verdict <file>    read a pull request's check runs (GitHub's JSON) and print wait, merge or stop (STU-0573)
//   pnpm bot-release tag               print the tag for the version in package.json: v1.0.2 (STU-0574)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Every file that names Studio's version; release.yml refuses a tag that differs from any of them. */
export const VERSION_FILES = ["package.json", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock"] as const;

/** The next patch version: "1.0.1" -> "1.0.2". A Beta ("1.1.0-beta.2") becomes its own final version, "1.1.0". */
export function nextPatch(version: string): string {
  const match = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/.exec(version);
  if (!match) throw new Error(`${version} is not a version such as 1.0.1`);
  const [, major, minor, patch, pre] = match;
  return pre ? `${major}.${minor}.${patch}` : `${major}.${minor}.${Number(patch) + 1}`;
}

/** One file's text with Studio's version changed from `from` to `to`; throws when the file doesn't name `from`. */
export function withVersion(file: (typeof VERSION_FILES)[number], text: string, from: string, to: string): string {
  const shapes: Record<(typeof VERSION_FILES)[number], RegExp> = {
    "package.json": /^(  "version": ")([^"]+)(",)$/m,
    "src-tauri/tauri.conf.json": /^(  "version": ")([^"]+)(",)$/m,
    "src-tauri/Cargo.toml": /^(version = ")([^"]+)(")$/m,
    "src-tauri/Cargo.lock": /(\nname = "tutors-studio"\nversion = ")([^"]+)(")/,
  };
  const shape = shapes[file];
  const found = shape.exec(text.replaceAll("\r\n", "\n"));
  if (!found || found[2] !== from) throw new Error(`${file} doesn't name Studio ${from}`);
  return text.replaceAll("\r\n", "\n").replace(shape, `$1${to}$3`);
}

/** Raises Studio's patch version in every file that names it, and returns the new version. */
export function raiseVersion(root = "."): string {
  const from = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string }).version;
  const to = nextPatch(from);
  for (const file of VERSION_FILES) writeFileSync(join(root, file), withVersion(file, readFileSync(join(root, file), "utf8"), from, to));
  return to;
}

/** A check run on a pull request's head, as GitHub's check-runs API gives it. */
export interface CheckRun {
  name: string;
  status: "queued" | "in_progress" | "completed" | string;
  conclusion: string | null;
}

/**
 * The checks a bot pull request must pass before it merges itself: Studio's tests on each system, the desktop
 * journeys on Windows, and the installers built and installed on each system (release.yml on a pull request).
 */
export const REQUIRED_CHECKS = [
  "First green test (Windows, nothing cached)",
  "Checks (ubuntu-latest)",
  "Checks (ubuntu-22.04)",
  "Checks (windows-latest)",
  "Checks (macos-latest)",
  "Desktop journeys (Windows)",
  "Build (Linux)",
  "Build (Windows)",
  "Build (macOS)",
];

const PASSED = new Set(["success", "skipped", "neutral"]);

/**
 * Whether the bot's pull request merges now (STU-0573): "stop" once any check failed, "wait" while a required check
 * hasn't run or any check is still running, and "merge" only when every required check passed and nothing failed.
 */
export function verdict(checks: CheckRun[], required: readonly string[] = REQUIRED_CHECKS): "wait" | "merge" | "stop" {
  if (checks.some((check) => check.status === "completed" && !PASSED.has(check.conclusion ?? ""))) return "stop";
  if (checks.some((check) => check.status !== "completed")) return "wait";
  const passed = new Set(checks.map((check) => check.name));
  return required.every((name) => passed.has(name)) ? "merge" : "wait";
}

/** The tag a Studio version is released under (STU-0574): "v1.0.2". */
export const tagFor = (version: string) => `v${version}`;

if (process.argv[1]?.endsWith("bot-release.ts")) {
  const [command, file] = process.argv.slice(2);
  if (command === "version") console.log(raiseVersion());
  else if (command === "verdict") console.log(verdict((JSON.parse(readFileSync(file, "utf8")) as { check_runs: CheckRun[] }).check_runs));
  else if (command === "tag") console.log(tagFor((JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version));
  else {
    console.error("Usage: pnpm bot-release version | verdict <check-runs.json> | tag");
    process.exit(2);
  }
}
