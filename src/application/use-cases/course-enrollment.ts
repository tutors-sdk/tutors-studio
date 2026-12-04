import { withSetting } from "../../domain/course-settings.ts";
import { ENROLLMENT_WORDS, enrollmentFrom, enrollmentProblem, enrollmentYaml, type Enrollment } from "../../domain/enrollment.ts";
import { BIN_FOLDER, binName } from "../../domain/history.ts";
import type { FileOp } from "../../domain/plan.ts";
import type { ArrangePlan } from "../ports/authoring.ts";
import type { FileSystemPort } from "../ports/file-system.ts";

const PROPERTIES = "properties.yaml";
const ENROLLMENT = "enrollment.yaml";

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const encode = (text: string) => new TextEncoder().encode(text);
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((value, index) => value === b[index]);
const people = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

/** Who may see a course, for Advanced mode (STU-0540 to STU-0543): read from the course, changed only through accepted plans. */
export function courseEnrollmentUseCases(deps: { fs: FileSystemPort; newId: () => string }) {
  const { fs } = deps;
  const readText = async (path: string) => ((await fs.exists(path)) ? decode(await fs.read(path)) : "");

  async function courseEnrollment(): Promise<Enrollment> {
    return enrollmentFrom(await readText(PROPERTIES), await readText(ENROLLMENT));
  }

  return {
    courseEnrollment,

    /**
     * The plan that sets who may see the course: `auth` and `private` in properties.yaml, and enrollment.yaml, which
     * goes to the bin when it lists nobody (STU-0541, STU-0542); or why it can't be written (STU-0543).
     */
    async planEnrollment(wanted: Enrollment): Promise<ArrangePlan> {
      const tidy: Enrollment = {
        ...wanted,
        educators: wanted.educators.map((login) => login.trim()).filter((login) => login !== ""),
        students: wanted.students.map((student) => ({ id: student.id.trim(), name: student.name.trim() })).filter((student) => student.id !== ""),
      };
      const problem = enrollmentProblem(tidy);
      if (problem !== null) return { ok: false, message: problem };
      const now = await courseEnrollment();
      const ops: FileOp[] = [];
      const said: string[] = [];
      const properties = await readText(PROPERTIES);
      let yaml = properties;
      if (tidy.signIn !== now.signIn) {
        yaml = withSetting(yaml, "auth", tidy.signIn ? "1" : null);
        said.push(tidy.signIn ? "ask students to sign in with GitHub" : "let anyone see it without signing in");
      }
      if (tidy.hidden !== now.hidden) {
        yaml = withSetting(yaml, "private", tidy.hidden ? "1" : null);
        said.push(tidy.hidden ? "keep it out of the Tutors catalogue" : "list it in the Tutors catalogue");
      }
      if (yaml !== properties) ops.push({ op: "write", path: PROPERTIES, content: encode(yaml) });
      const sameEducators = sameList(tidy.educators, now.educators);
      const sameStudents = sameList(
        tidy.students.map((student) => `${student.id}\n${student.name}`),
        now.students.map((student) => `${student.id}\n${student.name}`),
      );
      if (!sameEducators || !sameStudents) {
        const written = enrollmentYaml(tidy);
        if (written !== "") ops.push({ op: "write", path: ENROLLMENT, content: encode(written) });
        else if (await fs.exists(ENROLLMENT)) {
          const binned = new Set((await fs.exists(BIN_FOLDER)) ? (await fs.list(BIN_FOLDER)).map((entry) => entry.name) : []);
          ops.push({ op: "move", from: ENROLLMENT, to: `${BIN_FOLDER}/${binName(ENROLLMENT, binned)}` });
        }
        if (!sameEducators) said.push(tidy.educators.length === 0 ? "list no educators" : `let in ${people(tidy.educators.length, "educator")}`);
        if (!sameStudents) said.push(tidy.students.length === 0 ? "let in anyone who signs in" : `let in only ${people(tidy.students.length, "listed student")}`);
      }
      if (ops.length === 0) return { ok: false, message: ENROLLMENT_WORDS.same };
      return { ok: true, plan: { id: deps.newId(), summary: `Change who can see the course: ${said.join(", ")}`, ops }, notes: [], select: "" };
    },
  };
}
