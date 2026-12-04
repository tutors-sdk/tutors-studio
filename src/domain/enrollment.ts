/**
 * Who may see a course (STU-0540 to STU-0543), for Advanced mode: Tutors asks students to sign in with GitHub when
 * properties.yaml sets `auth: 1`, and then lets in only the educators and the whitelist enrollment.yaml lists.
 * `private: 1` keeps the course out of Tutors' catalogue. enrollment.yaml lists `educators` and `whitelist` (GitHub
 * logins) and `students` (each a name and an id), as course-rules' V006 checks. Pure.
 */

export interface Enrollment {
  /** `auth: 1`: students sign in with GitHub before they see the course. */
  signIn: boolean;
  /** `private: 1`: the course stays out of Tutors' catalogue. */
  hidden: boolean;
  /** GitHub logins of the staff who always see the course. */
  educators: string[];
  /** The students let in: their GitHub login, and the name Tutors shows for them, "" for none. */
  students: { id: string; name: string }[];
}

/** Studio's words for who may see a course. */
export const ENROLLMENT_WORDS = {
  heading: "Who can see this course",
  lead: "For Advanced mode. Tutors asks students to sign in with GitHub, then lets in only the people listed here.",
  signIn: "Students sign in with GitHub to see it",
  hidden: "Keep it out of the Tutors catalogue",
  educators: "Educators",
  educatorsHint: "GitHub usernames, one a line. They always see the course.",
  students: "Students",
  studentsHint: "One a line: a GitHub username, then a comma and a name if you like, such as octocat, Mona Lisa. Leave it empty to let in anyone who signs in.",
  save: "Save who can see it",
  notALogin: (login: string) => `"${login}" isn't a GitHub username. Use letters, numbers and single hyphens, as in github.com/octocat.`,
  needsSignIn: "Tutors only checks the list when students sign in. Tick sign in with GitHub, or empty the lists.",
  same: "That is already who can see the course.",
} as const;

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/** A list in enrollment.yaml, read from its block or its [a, b] form. */
function listOf(yaml: string, key: string): string[] {
  const lines = yaml.split(/\r?\n/);
  const at = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (at === -1) return [];
  const inline = lines[at].slice(key.length + 1).trim();
  if (inline.startsWith("["))
    return inline
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((entry) => unquote(entry.trim()))
      .filter((entry) => entry !== "");
  const items: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (/^\S/.test(line)) break;
    const item = /^\s*-\s*(.*)$/.exec(line);
    if (item) items.push(item[1].trim());
    else if (items.length > 0 && line.trim() !== "") items[items.length - 1] += `\n${line.trim()}`;
  }
  return items;
}

const unquote = (value: string) => (/^(["']).*\1$/.test(value) ? value.slice(1, -1) : value);

/** One student entry, `{name: X, id: y}` or a block of `name:` and `id:` lines. */
function studentOf(entry: string): { id: string; name: string } | null {
  const pairs = entry.startsWith("{") ? entry.replace(/^\{|\}$/g, "").split(",") : entry.split("\n");
  const field = (key: string) => {
    const pair = pairs.find((part) => part.trim().startsWith(`${key}:`));
    return pair === undefined
      ? ""
      : unquote(
          pair
            .trim()
            .slice(key.length + 1)
            .trim(),
        );
  };
  const id = field("id") || field("github");
  return id === "" ? null : { id, name: field("name") };
}

/** Who may see the course, from properties.yaml and enrollment.yaml ("" for a file the course doesn't have). */
export function enrollmentFrom(properties: string, enrollment: string): Enrollment {
  const flag = (key: string) => new RegExp(`^${key}:\\s*["']?(1|true)["']?\\s*$`, "m").test(properties);
  const named = new Map(listOf(enrollment, "students").flatMap((entry) => (studentOf(entry) ? [[studentOf(entry)!.id, studentOf(entry)!.name] as const] : [])));
  const whitelist = listOf(enrollment, "whitelist").map(unquote);
  const ids = [...whitelist, ...[...named.keys()].filter((id) => !whitelist.includes(id))];
  return {
    signIn: flag("auth"),
    hidden: flag("private"),
    educators: listOf(enrollment, "educators").map(unquote),
    students: ids.map((id) => ({ id, name: named.get(id) ?? "" })),
  };
}

/** The students from the lecturer's lines: "octocat, Mona Lisa" or "octocat". */
export const studentsFrom = (text: string): { id: string; name: string }[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => {
      const comma = line.indexOf(",");
      return comma === -1 ? { id: line, name: "" } : { id: line.slice(0, comma).trim(), name: line.slice(comma + 1).trim() };
    });

/** The lines the form shows for students. */
export const studentLines = (students: readonly { id: string; name: string }[]): string => students.map((s) => (s.name === "" ? s.id : `${s.id}, ${s.name}`)).join("\n");

const yamlText = (value: string) => (/^[A-Za-z0-9][\w .'-]*$/.test(value) && !/^\d+$/.test(value) && !/^(true|false|null|yes|no)$/i.test(value) ? value : JSON.stringify(value));

/** enrollment.yaml for these people, as course-rules' V006 reads it; "" when it lists nobody. */
export function enrollmentYaml(wanted: Enrollment): string {
  const lines: string[] = [];
  if (wanted.educators.length > 0) lines.push("educators:", ...wanted.educators.map((login) => `  - ${yamlText(login)}`));
  if (wanted.students.length > 0) {
    lines.push("whitelist:", ...wanted.students.map((student) => `  - ${yamlText(student.id)}`));
    const named = wanted.students.filter((student) => student.name !== "");
    if (named.length > 0) lines.push("students:", ...named.map((student) => `  - name: ${yamlText(student.name)}\n    id: ${yamlText(student.id)}`));
  }
  return lines.length === 0 ? "" : `${lines.join("\n")}\n`;
}

/** Why these people can't be written, or null when they can (STU-0543). */
export function enrollmentProblem(wanted: Enrollment): string | null {
  for (const login of [...wanted.educators, ...wanted.students.map((student) => student.id)]) if (!LOGIN.test(login)) return ENROLLMENT_WORDS.notALogin(login);
  if (!wanted.signIn && (wanted.educators.length > 0 || wanted.students.length > 0)) return ENROLLMENT_WORDS.needsSignIn;
  return null;
}
