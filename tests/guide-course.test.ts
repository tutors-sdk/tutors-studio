import { describe, expect, it } from "vitest";
import { inGuide } from "../src/domain/guide.ts";
import { createGuideCourse, planGuideCourse } from "../src/application/use-cases/guide-course.ts";
import { MemoryFileSystem } from "../src/adapters/fs/memory/memory-fs.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("the Studio guide's files (ADR 0072)", () => {
  it("leaves out the Tutors tools' build output and hidden files", () => {
    expect(inGuide("course.md")).toBe(true);
    expect(inGuide("topic-01-welcome/note-01-how-studio-works/img/helper.png")).toBe(true);
    expect(inGuide("json/tutors.json")).toBe(false);
    expect(inGuide("html/index.html")).toBe(false);
    expect(inGuide(".gitignore")).toBe(false);
    expect(inGuide("topic-01/.DS_Store")).toBe(false);
    expect(inGuide("")).toBe(false);
  });

  it("is one plan of writes, in path order, that says what it makes", () => {
    const plan = planGuideCourse(
      [
        { path: "topic-01/topic.md", content: bytes("# Week 1\n") },
        { path: "course.md", content: bytes("# Guide\n") },
        { path: "json/tutors.json", content: bytes("{}") },
      ],
      () => "plan-1",
    );
    expect(plan.ops.map((op) => (op.op === "write" ? op.path : ""))).toEqual(["course.md", "topic-01/topic.md"]);
    expect(plan.summary).toBe("Make the Tutors Studio guide in a folder called tutors-studio-guide: 2 files");
  });

  it("makes nothing when this Studio carries no guide", async () => {
    let made = false;
    const result = await createGuideCourse({
      guide: { files: async () => [] },
      newId: () => "plan-1",
      makeFolder: async () => ((made = true), new MemoryFileSystem()),
    });
    expect(result).toEqual({ ok: false, reason: "This copy of Studio carries no guide, so nothing was created." });
    expect(made).toBe(false);
  });

  it("says why when its folder can't be made", async () => {
    const result = await createGuideCourse({
      guide: { files: async () => [{ path: "course.md", content: bytes("# Guide\n") }] },
      newId: () => "plan-1",
      makeFolder: async () => {
        throw new Error("tutors-studio-guide already exists");
      },
    });
    expect(result).toEqual({ ok: false, reason: "Nothing was created: tutors-studio-guide already exists" });
  });
});
