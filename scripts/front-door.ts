/**
 * Builds the front door, Studio's one-page website (ADR 0054):
 *
 *   pnpm front-door [out folder] [--no-film] [--no-guide]
 *
 * It copies site/ with Studio's own tokens, font and icon, records the film (scripts/film.ts) into
 * film/, and builds the Studio guide (guide/, ADR 0072) as a website of its own into guide/ with
 * tutors-lite at the version tutors-bundle.json pins. The Front door workflow publishes the folder to
 * GitHub Pages. Out folder defaults to _site.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { film } from "./film.ts";

const root = resolve(import.meta.dirname, "..");

/** The tokens, with their font addresses made relative so the page works under any path. */
export function siteTokens(tokens: string): string {
  return tokens.replaceAll('url("/fonts/', 'url("fonts/');
}

/**
 * A tutors-lite page made to work under a path on GitHub Pages: links out of the course lose the "./"
 * tutors-lite puts before them, and its absolute stylesheet and icon addresses become relative.
 */
export function guidePage(html: string, depth: number): string {
  const up = "../".repeat(depth) || "./";
  return html
    .replace(/(href|src)="\.\/(https?:\/\/)/g, '$1="$2')
    .replaceAll('href="/global.css"', `href="${up}global.css"`)
    .replaceAll('href="/favicon.ico"', `href="${up}course.png"`);
}

function fixPages(folder: string, depth: number): void {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) fixPages(path, depth + 1);
    else if (name.endsWith(".html")) writeFileSync(path, guidePage(readFileSync(path, "utf8"), depth));
  }
}

/** The Studio guide as a website, into out/guide. */
export function guideSite(out: string): void {
  const guide = join(root, "guide");
  const bundle = JSON.parse(readFileSync(join(root, "tutors-bundle.json"), "utf8")) as { website: string; deno: string };
  rmSync(join(guide, "html"), { recursive: true, force: true });
  execFileSync("npx", ["-y", `deno@${bundle.deno}`, "run", "-A", "--no-lock", "--node-modules-dir=none", `jsr:${bundle.website}`], { cwd: guide, stdio: "inherit" });
  const site = join(out, "guide");
  cpSync(join(guide, "html"), site, { recursive: true });
  rmSync(join(guide, "html"), { recursive: true, force: true });
  fixPages(site, 0);
}

export async function frontDoor(out: string, withFilm: boolean, withGuide = true): Promise<void> {
  rmSync(out, { recursive: true, force: true });
  cpSync(join(root, "site"), out, { recursive: true });
  writeFileSync(join(out, "paper-tokens.css"), siteTokens(readFileSync(join(root, "src/ui/paper-tokens.css"), "utf8")));
  mkdirSync(join(out, "fonts"), { recursive: true });
  for (const font of ["Inter-Variable.woff2", "Inter-OFL.txt"]) copyFileSync(join(root, "public/fonts", font), join(out, "fonts", font));
  copyFileSync(join(root, "src-tauri/icons/128x128.png"), join(out, "icon.png"));
  if (withGuide) guideSite(out);
  if (withFilm) await film(join(out, "film"));
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? "")}`) {
  const args = process.argv.slice(2);
  const out = resolve(args.find((arg) => !arg.startsWith("--")) ?? "_site");
  await frontDoor(out, !args.includes("--no-film"), !args.includes("--no-guide"));
  console.log(`The front door is in ${out}.`);
}
