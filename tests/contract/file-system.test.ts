import { linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { NodeFileSystem } from "../../src/adapters/fs/node/node-fs.ts";
import { fileSystemContract } from "./file-system.contract.ts";

fileSystemContract("fs/memory", async (files) => new MemoryFileSystem(files));

const onDisk = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), "studio-fs-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
};
fileSystemContract("fs/node", async (files) => new NodeFileSystem(onDisk(files)));

it("fs/node refuses a path that leaves the course folder (STU-0006)", async () => {
  const fs = new NodeFileSystem(onDisk({ "course.md": "# C" }));
  await expect(fs.read("../outside.md")).rejects.toThrow("outside the course folder");
  await expect(fs.write("../../x", new Uint8Array())).rejects.toThrow("outside the course folder");
});

it("fs/memory notifies watchers on every change and stops after unsubscribe", async () => {
  const fs = new MemoryFileSystem({ "a.md": "a" });
  let calls = 0;
  const stop = fs.watch(() => calls++);
  await fs.write("b.md", new Uint8Array());
  await fs.move("b.md", "c.md");
  await fs.remove("c.md");
  stop();
  await fs.write("d.md", new Uint8Array());
  expect(calls).toBe(3);
});

/** A link, or null where this machine can't make one (Windows without Developer Mode). */
const linked = (target: string, at: string, kind: "dir" | "file") => {
  try {
    symlinkSync(target, at, kind === "dir" ? "junction" : "file");
    return at;
  } catch {
    return null;
  }
};

it("fs/node refuses to write, move or remove through a linked folder, and the folder it reaches is untouched (STU-0375)", async () => {
  const outside = onDisk({ "slides.pdf": "%PDF original" });
  const root = onDisk({ "course.md": "# C" });
  if (linked(outside, join(root, "topic-01"), "dir") === null) return;
  const fs = new NodeFileSystem(root);
  await expect(fs.write("topic-01/slides.pdf", new TextEncoder().encode("%PDF new"))).rejects.toThrow("topic-01 is a link");
  await expect(fs.write("topic-01/talk-01/talk.md", new TextEncoder().encode("# T"))).rejects.toThrow("topic-01 is a link");
  await expect(fs.move("topic-01/slides.pdf", ".tutors-bin/slides.pdf")).rejects.toThrow("topic-01 is a link");
  await expect(fs.remove("topic-01/slides.pdf")).rejects.toThrow("topic-01 is a link");
  // The link itself can go to the bin: only the link moves.
  await fs.move("topic-01", ".tutors-bin/topic-01");
  expect(readFileSync(join(outside, "slides.pdf"), "utf8")).toBe("%PDF original");
});

it("fs/node writes over a linked file by replacing the link, and the file it pointed at is unchanged (STU-0376)", async () => {
  const outside = onDisk({ "slides.pdf": "%PDF original" });
  const root = onDisk({ "topic-01/talk-01/talk.md": "# T" });
  if (linked(join(outside, "slides.pdf"), join(root, "topic-01/talk-01/slides.pdf"), "file") === null) return;
  const fs = new NodeFileSystem(root);
  await fs.write("topic-01/talk-01/slides.pdf", new TextEncoder().encode("%PDF new"));
  expect(readFileSync(join(outside, "slides.pdf"), "utf8")).toBe("%PDF original");
  expect(lstatSync(join(root, "topic-01/talk-01/slides.pdf")).isSymbolicLink()).toBe(false);
  expect(new TextDecoder().decode(await fs.read("topic-01/talk-01/slides.pdf"))).toBe("%PDF new");
});

it("fs/node writes over a file with another name elsewhere and leaves that name unchanged (STU-0376)", async () => {
  const outside = onDisk({ "notes.md": "# Mine" });
  const root = onDisk({ "course.md": "# C" });
  linkSync(join(outside, "notes.md"), join(root, "notes.md"));
  const fs = new NodeFileSystem(root);
  await fs.write("notes.md", new TextEncoder().encode("# Studio's"));
  expect(readFileSync(join(outside, "notes.md"), "utf8")).toBe("# Mine");
  await fs.remove("notes.md");
  expect(readFileSync(join(outside, "notes.md"), "utf8")).toBe("# Mine");
});
