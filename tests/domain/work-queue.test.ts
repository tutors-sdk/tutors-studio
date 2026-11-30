import { describe, expect, it } from "vitest";
import { SELECTION_GONE, placeLine, putLater, queueCount, samePlace, stateLine, type TaskPlace } from "../../src/domain/work-queue.ts";

const asked = { title: "Flexbox", text: "# Flexbox\n\nA row.\n\n## Try it", selected: "A row." };
const place = (path: string, page: string | null = null): TaskPlace => ({
  courseKey: "/web",
  course: "Web",
  path,
  where: "Writing a page",
  trail: ["Week 2"],
  page: page ? { path: page, title: "Flexbox", editor: "writing" } : null,
});

describe("the helper's queue (ADR 0076)", () => {
  it("puts writing in place of the words selected only when they are in the page once (STU-0403)", () => {
    expect(putLater(asked, "# Flexbox\n\nA row.\n\nMore.", "A row or a column.", "selection")).toEqual({
      ok: true,
      writing: "# Flexbox\n\nA row or a column.\n\nMore.",
      into: "selection",
      changed: true,
    });
    expect(putLater(asked, "A row. A row.", "x", "selection")).toEqual({ ok: false, message: SELECTION_GONE });
    expect(putLater(asked, "# Flexbox", "x", "selection")).toEqual({ ok: false, message: SELECTION_GONE });
    expect(putLater({ ...asked, selected: "" }, asked.text, "x", "selection")).toEqual({ ok: false, message: SELECTION_GONE });
  });

  it("puts a whole page in, and knows whether the page changed after asking (STU-0404)", () => {
    expect(putLater(asked, `${asked.text}\n`, "# New", "page")).toEqual({ ok: true, writing: "# New", into: "page", changed: false });
    expect(putLater(asked, "# Flexbox", "# New", "page")).toMatchObject({ changed: true });
  });

  it("names a place and the state of a task (STU-0399)", () => {
    expect(placeLine({ ...place("topic-02"), course: null, courseKey: null, trail: [] })).toBe("Writing a page");
    expect(placeLine(place("topic-02"))).toBe("Web › Week 2");
    expect(placeLine({ ...place("topic-02/talk", "topic-02/talk/talk.md"), trail: ["Week 2", "Flexbox"] })).toBe("Web › Week 2 › Flexbox");
    expect(stateLine("waiting", 0)).toBe("Next in the queue");
    expect(stateLine("working", 0)).toBe("Working on it…");
    expect(queueCount([])).toBe("");
    expect(queueCount(["done", "cancelled"])).toBe("");
  });

  it("tells the same page from another (STU-0402)", () => {
    expect(samePlace(place("a", "a/p.md"), place("a", "a/p.md"))).toBe(true);
    expect(samePlace(place("a", "a/p.md"), place("a"))).toBe(false);
    expect(samePlace(place("a"), { ...place("a"), courseKey: "/other" })).toBe(false);
  });
});
