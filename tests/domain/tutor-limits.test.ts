import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { platformLimits } from "../../src/adapters/tutor/platform/platform-limits.ts";
import { publishedPath, rulesAfter, TUTOR_DEPTHS, TUTOR_HINTS, tutorYaml, withoutWidening, type TutorPolicy } from "../../src/domain/tutor-limits.ts";

const PLACES = ["topic-01", "topic-01/lab-01", "topic-01/lab-01/Setup", "topic-02", "topic-02/unit-1/talk"];
const LEVELS = platformLimits.levels();

const policies: fc.Arbitrary<TutorPolicy> = fc.record({
  level: fc.constantFrom(...LEVELS.map((level) => level.id)),
  hints: fc.constantFrom(...TUTOR_HINTS),
  rules: fc.uniqueArray(
    fc.oneof(
      fc.record({ where: fc.constantFrom(...PLACES), hints: fc.constantFrom(...TUTOR_HINTS) }),
      fc.record({ where: fc.constantFrom(...PLACES), depth: fc.constantFrom(...TUTOR_DEPTHS) }),
      fc.record({ where: fc.constantFrom(...PLACES), hints: fc.constantFrom(...TUTOR_HINTS), depth: fc.constantFrom(...TUTOR_DEPTHS), solution: fc.constant(true) }),
    ),
    { selector: (rule) => rule.where },
  ),
});
const ceilingOf = (policy: TutorPolicy) => LEVELS.find((level) => level.id === policy.level)!.depth;

describe("the tutor's limits as Studio writes them", () => {
  it("are what the platform reads back, whatever they are", () => {
    fc.assert(
      fc.property(policies, (policy) => {
        const read = platformLimits.read(tutorYaml(policy));
        expect(read).toEqual({ ok: true, policy: { ...policy, rules: [...policy.rules].sort((a, b) => (a.where < b.where ? -1 : 1)) } });
      }),
    );
  });

  it("never hold a rule the platform refuses, at any place", () => {
    fc.assert(
      fc.property(policies, (policy) => {
        const tidy = withoutWidening(policy, ceilingOf(policy));
        for (const place of ["", ...PLACES]) expect(platformLimits.at(tidy, place).ok, `${place} in ${tutorYaml(tidy)}`).toBe(true);
        // Nothing that was allowed as written is taken out.
        if (PLACES.every((place) => platformLimits.at(policy, place).ok)) expect(new Set(tidy.rules)).toEqual(new Set(policy.rules));
      }),
    );
  });

  it("say what a hand-written file got wrong, in the platform's words", () => {
    for (const yaml of ["", "- a list", "level: first-year", 'level: first-year\nhints: reviewed\nrules:\n  - where: "/topic-01"\n    hints: "off"', "level: ["]) {
      const read = platformLimits.read(yaml);
      expect(read.ok).toBe(false);
      expect(read.ok || read.problem).toBeTruthy();
    }
    expect(platformLimits.read("level: first-year\nhints: off")).toEqual({ ok: true, policy: { level: "first-year", hints: "off", rules: [] } });
  });
});

describe("where Tutors publishes a file", () => {
  it("names a lab's step by its name, without its number", () => {
    expect(publishedPath("topic-01/lab-01/02.Worked example.md")).toBe("topic-01/lab-01/Worked example");
    expect(publishedPath("topic-01/lab-01")).toBe("topic-01/lab-01");
    expect(publishedPath("topic-01/v1.2.md")).toBe("topic-01/v1.2.md");
  });
});

describe("the rules after a plan's moves", () => {
  const rules = [
    { where: "topic-01", hints: "off" as const },
    { where: "topic-01/lab-01/Setup", solution: true },
    { where: "topic-010", depth: "hint" as const },
  ];
  const where = (ops: Parameters<typeof rulesAfter>[1]) => rulesAfter(rules, ops).map((rule) => rule.where);

  it("follow a folder through the names a reorder passes through, and leave its neighbours", () => {
    const ops = [
      { op: "move" as const, from: "topic-01", to: "topic-02.tutors-rewire" },
      { op: "move" as const, from: "topic-02.tutors-rewire", to: "topic-02" },
    ];
    expect(where(ops)).toEqual(["topic-02", "topic-02/lab-01/Setup", "topic-010"]);
  });

  it("stay put when a step only changes number, and go with what goes to the bin", () => {
    expect(where([{ op: "move", from: "topic-01/lab-01/01.Setup.md", to: "topic-01/lab-01/03.Setup.md" }])).toEqual(rules.map((rule) => rule.where));
    expect(where([{ op: "move", from: "topic-01/lab-01", to: ".tutors-bin/lab-01" }])).toEqual(["topic-01", "topic-010"]);
  });
});
