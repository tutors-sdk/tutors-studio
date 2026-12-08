import { describe, expect, it } from "vitest";
import { enrollmentFrom, enrollmentProblem, enrollmentYaml, studentLines, studentsFrom } from "../../src/domain/enrollment.ts";

describe("who may see a course (STU-0540 to STU-0543)", () => {
  it("reads auth and private as 1 or true, and the lists in their block or [a, b] form", () => {
    const read = enrollmentFrom(
      'auth: "1"\nprivate: true\n',
      "educators: [lgriffin, 'edeleastar']\nwhitelist:\n  - ada\nstudents:\n  - {name: Ada Lovelace, id: ada}\n  - name: Alan Turing\n    id: alan\n",
    );
    expect(read).toEqual({
      signIn: true,
      hidden: true,
      educators: ["lgriffin", "edeleastar"],
      students: [
        { id: "ada", name: "Ada Lovelace" },
        { id: "alan", name: "Alan Turing" },
      ],
    });
  });

  it("reads nothing from tutors-create's commented-out template", () => {
    expect(enrollmentFrom("", "# educators:\n#   - lecturer-github-id\n")).toEqual({ signIn: false, hidden: false, educators: [], students: [] });
  });

  it("writes what it reads back, quoting a login YAML would read as a number", () => {
    const wanted = {
      signIn: true,
      hidden: false,
      educators: ["lgriffin"],
      students: [
        { id: "1234", name: "" },
        { id: "ada", name: "Lovelace, Ada: Countess" },
      ],
    };
    const yaml = enrollmentYaml(wanted);
    expect(yaml).toContain('  - "1234"');
    expect(enrollmentFrom("auth: 1", yaml)).toEqual(wanted);
    expect(enrollmentYaml({ ...wanted, educators: [], students: [] })).toBe("");
  });

  it("takes the lecturer's lines and gives them back", () => {
    const students = studentsFrom("octocat, Mona Lisa\n\n hubot \n");
    expect(students).toEqual([
      { id: "octocat", name: "Mona Lisa" },
      { id: "hubot", name: "" },
    ]);
    expect(studentLines(students)).toBe("octocat, Mona Lisa\nhubot");
  });

  it("refuses a name that isn't a GitHub username, and lists without sign-in", () => {
    expect(enrollmentProblem({ signIn: true, hidden: false, educators: ["bad--name"], students: [] })).toContain('"bad--name"');
    expect(enrollmentProblem({ signIn: false, hidden: true, educators: [], students: [{ id: "ada", name: "" }] })).toContain("sign in");
    expect(enrollmentProblem({ signIn: false, hidden: true, educators: [], students: [] })).toBeNull();
  });
});
