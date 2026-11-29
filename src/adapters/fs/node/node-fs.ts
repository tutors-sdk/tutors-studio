import { watch as fsWatch } from "node:fs";
import { lstat, mkdir, readdir, readFile, rename, rm, rmdir, stat, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import type { DirEntry, FileSystemPort } from "../../../application/ports/file-system.ts";

/** The open course on the local disk through node:fs: the headless CLI's adapter, and how CI replays journeys. */
export class NodeFileSystem implements FileSystemPort {
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  /** Resolves a course-relative path, refusing anything that would leave the course folder. */
  private at(path: string): string {
    const full = resolve(this.root, path.replaceAll("\\", "/"));
    if (full !== this.root && !full.startsWith(this.root + sep)) throw new Error(`${path}: outside the course folder`);
    return full;
  }

  /**
   * A path Studio changes: `at`, and no folder on the way to it may be a link, so a write, move or remove never
   * lands in, or takes from, a folder outside the course a link points at (STU-0375). The last part may be a
   * link: moving or removing it touches only the link, and `write` replaces it.
   */
  private async changing(path: string): Promise<string> {
    const full = this.at(path);
    const parts = relative(this.root, full).split(sep).filter(Boolean);
    let folder = this.root;
    for (const part of parts.slice(0, -1)) {
      folder = join(folder, part);
      const found = await lstat(folder).catch(() => null);
      if (found === null) break;
      if (found.isSymbolicLink())
        throw new Error(`${path}: ${relative(this.root, folder).split(sep).join("/")} is a link to a folder outside the course, so Studio won't change anything through it`);
    }
    return full;
  }

  async list(dir: string): Promise<DirEntry[]> {
    const entries = await readdir(this.at(dir), { withFileTypes: true });
    return Promise.all(
      entries.map(async (entry): Promise<DirEntry> => {
        const full = join(this.at(dir), entry.name);
        // A link is listed as a file of its own, as it always was, and marked so emptying the bin takes only the link.
        if (entry.isSymbolicLink()) return { name: entry.name, kind: "file", size: (await lstat(full)).size, link: true };
        return entry.isDirectory() ? { name: entry.name, kind: "dir" } : { name: entry.name, kind: "file", size: (await stat(full)).size };
      }),
    );
  }

  async read(path: string): Promise<Uint8Array> {
    return new Uint8Array(await readFile(this.at(path)));
  }

  /**
   * Writes a new file: beside the path, then renamed over it. Whatever was there (a link, or a file with another
   * name elsewhere) is replaced, never written through, so the file it reached is unchanged (STU-0376).
   */
  async write(path: string, bytes: Uint8Array): Promise<void> {
    const full = await this.changing(path);
    await mkdir(dirname(full), { recursive: true });
    const temp = join(dirname(full), `.${basename(full)}.studio-${process.pid}`);
    await writeFile(temp, bytes);
    try {
      if ((await lstat(full).catch(() => null))?.isSymbolicLink()) await removeLink(full);
      await rename(temp, full);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  }

  async move(from: string, to: string): Promise<void> {
    const source = await this.changing(from);
    const target = await this.changing(to);
    if (await this.exists(to)) throw new Error(`${to}: already exists`);
    await mkdir(dirname(target), { recursive: true });
    await rename(source, target);
  }

  async exists(path: string): Promise<boolean> {
    try {
      await stat(this.at(path));
      return true;
    } catch {
      return false;
    }
  }

  async remove(path: string): Promise<void> {
    const full = await this.changing(path);
    const found = await lstat(full);
    if (found.isSymbolicLink()) await removeLink(full);
    else if (found.isDirectory()) await rmdir(full);
    else await rm(full);
  }

  watch(onChange: () => void): () => void {
    const watcher = fsWatch(this.root, { recursive: true }, () => onChange());
    return () => watcher.close();
  }
}

/** Takes away a link, never what it points at: `unlink` for a file link, `rmdir` for a Windows folder link. */
async function removeLink(link: string): Promise<void> {
  await unlink(link).catch(() => rmdir(link));
}

/**
 * Makes a new course's folder under `parent` and opens it. `mkdir` without `recursive` fails when the
 * folder exists, so an existing course is never written into.
 */
export function nodeCourseFolder(parent: string): (name: string) => Promise<FileSystemPort> {
  return async (name) => {
    const folder = join(resolve(parent), name);
    await mkdir(resolve(parent), { recursive: true });
    try {
      await mkdir(folder);
    } catch (error) {
      if ((error as { code?: string }).code === "EEXIST") throw new Error(`${folder} already exists`);
      throw error;
    }
    return new NodeFileSystem(folder);
  };
}
