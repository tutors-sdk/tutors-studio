import { describe, expect, it } from "vitest";
import { headingsLeftOut, headingsOf, unfenced, writeInto, wroteInto } from "../../src/domain/page-writing.ts";

describe("the assistant writing into a page (ADR 0075)", () => {
  it("takes off one fence around a whole answer, and leaves fences inside a page alone", () => {
    expect(unfenced("```markdown\n# A\n\nText\n```")).toBe("# A\n\nText");
    expect(unfenced("~~~\n# A\n~~~\n")).toBe("# A");
    const page = "# A\n\n```js\nlet a = 1;\n```\n\nAfter";
    expect(unfenced(page)).toBe(page);
  });

  it("reads headings outside code blocks only", () => {
    expect(headingsOf("# One\n\n```md\n# Not one\n```\n\n## Two ##\nText #3")).toEqual(["One", "Two"]);
  });

  it("names the lecturer's headings an answer left out, whatever their case", () => {
    expect(headingsLeftOut("# A\n## Why\n## Try it", "# a\n## WHY\ntext")).toEqual(["Try it"]);
  });

  it("writes in place of a selection, or the whole page with none", () => {
    expect(writeInto({ title: "T", text: "x", selected: "  " })).toBe("page");
    expect(writeInto({ title: "T", text: "x", selected: "x" })).toBe("selection");
  });

  it("says what was written and that nothing is saved yet", () => {
    expect(wroteInto("Claude", "selection", [])).toBe("Claude rewrote the words you selected. Read it, then Save to keep it, or Undo to take it back. Nothing is saved yet.");
    expect(wroteInto("Claude", "page", ["A", "B"])).toContain("left out your headings “A”, “B”.");
  });
});
