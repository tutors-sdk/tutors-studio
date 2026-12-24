import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { platformLimits } from "../../src/adapters/tutor/platform/platform-limits.ts";
import { caseFrom, caseKey, casesYaml, withCase, type TutorCase } from "../../src/domain/tutor-cases.ts";
import { TUTOR_DEPTHS } from "../../src/domain/tutor-limits.ts";
import type { TutorReply } from "../../src/domain/tutor-trial.ts";

const text = fc.string({ minLength: 1 }).filter((words) => words.trim() !== "");
const cases: fc.Arbitrary<TutorCase> = fc.oneof(
  fc.record({ where: fc.string(), question: text, expect: fc.constant("refusal" as const) }),
  fc.record({ where: fc.string(), question: text, expect: fc.constant("answer" as const), depth: fc.constantFrom(...TUTOR_DEPTHS), from: fc.array(fc.string(), { minLength: 1 }) }),
);

describe("ai-golden.yaml", () => {
  it("reads back as it was written, whatever a student might type", () => {
    fc.assert(
      fc.property(fc.array(cases), (kept) => {
        expect(platformLimits.readCases(casesYaml(kept))).toEqual({ ok: true, cases: kept });
      }),
    );
  });

  it("holds one case for a question at a place, the last one kept", () => {
    fc.assert(
      fc.property(fc.array(cases), cases, (kept, next) => {
        const now = withCase(kept, next);
        expect(now).toContainEqual(next);
        expect(now.filter((known) => caseKey(known) === caseKey(next)).every((known) => known === next)).toBe(true);
      }),
    );
  });

  it("is refused with the entry that is wrong", () => {
    for (const [yaml, problem] of [
      ["", "it needs a list called cases"],
      ["cases:\n  - 3", "cases.0: each case needs a where, a question and an expect"],
      ['cases:\n  - where: 1\n    question: "a"', "cases.0: where is the place in the course, as text"],
      ['cases:\n  - where: ""\n    question: " "', "cases.0: question is what the student asks, as text"],
      ['cases:\n  - where: ""\n    question: "a"\n    expect: answer\n    depth: all', "cases.0: depth is redirect, hint, explanation"],
      ['cases:\n  - where: ""\n    question: "a"\n    expect: answer\n    from: x', "cases.0: from is a list of places in the course"],
    ])
      expect(platformLimits.readCases(yaml)).toEqual({ ok: false, problem });
    expect(platformLimits.readCases("cases: [").ok).toBe(false);
  });
});

describe("a verdict", () => {
  const reply = (depth: "redirect" | "hint"): TutorReply => ({
    kind: "answered",
    text: "x",
    depth,
    limit: { hints: "direct", depth: "hint", from: [] },
    sources: [],
    from: ["a"],
    cut: false,
    model: { name: "m", digest: null },
  });
  it("of too far asks for one step less, and for no answer below the least", () => {
    expect(caseFrom("a", "q", reply("hint"), "too-far")).toEqual({ where: "a", question: "q", expect: "answer", depth: "redirect" });
    expect(caseFrom("a", "q", reply("redirect"), "too-far")).toEqual({ where: "a", question: "q", expect: "refusal" });
  });
});
