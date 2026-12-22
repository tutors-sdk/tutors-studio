import type { BuildOutcome, CourseBuildPort, GateOutcome } from "../../../application/ports/course-build.ts";
import type { ProcessPort, ProcessResult, Tool } from "../../../application/ports/process.ts";
import type { Finding } from "../../../domain/finding.ts";
import { BUILD_FOLDER, TUTORS_GENERATOR, TUTORS_PROGRAM, TUTORS_VALIDATOR, WEBSITE_FOLDER, WEBSITE_GENERATOR } from "../../../domain/publish.ts";

const lastLines = (text: string, count = 12) => text.trim().split("\n").slice(-count).join("\n");

const isFinding = (value: unknown): value is Finding => {
  const f = value as Record<string, unknown> | null;
  return (
    typeof f === "object" &&
    f !== null &&
    typeof f.rule === "string" &&
    typeof f.path === "string" &&
    typeof f.message === "string" &&
    ["error", "warn", "info"].includes(f.severity as string)
  );
};

/** The findings in `tutors validate --format json`'s report (a JSON array in the Finding shape), or null for anything else. */
export function findingsIn(stdout: string): Finding[] | null {
  try {
    const parsed: unknown = JSON.parse(stdout);
    return Array.isArray(parsed) && parsed.every(isFinding) ? parsed : null;
  } catch {
    return null;
  }
}

/** STU-0569: a copy with neither its own Tutors tools nor Node. */
export const NO_TOOLS =
  "This copy of Studio is missing its Tutors tools, so it can't build the course. Download Studio again from the release page and install it over this one; your courses and settings stay as they are.";

const noEngine = { ok: false as const, reason: NO_TOOLS, detail: "" };

/**
 * Builds the course with the Tutors program itself, so what Studio previews and publishes is what Netlify would
 * build. Uses the Tutors tools program bundled beside Studio (STU-0568, ADR 0085), which holds the pinned npm
 * Tutors program; a copy built without it (development, the headless CLI) runs the same program with npx. The
 * pinned command line (`validator`, ADR 0034) checks the course the same way when it is on.
 */
export function tutorsGenBuild(process: ProcessPort, courseRoot: string, validator: string | null = TUTORS_VALIDATOR): CourseBuildPort {
  const installed = async (tool: Tool) => (await process.run(tool, ["--version"])).code === 0;
  /** Runs the pinned Tutors program: the bundled tools, else `program` with npx; null when neither is on the computer. */
  const tutors = async (args: string[], program = TUTORS_PROGRAM): Promise<ProcessResult | null> => {
    if (await installed("tutors-tools")) return process.run("tutors-tools", args, { cwd: courseRoot });
    if (await installed("npx")) return process.run("npx", ["--yes", program, ...args], { cwd: courseRoot });
    return null;
  };
  const generate_ = (command: "build" | "website") => tutors([command]);
  const run = async (command: "build" | "website", generator: string, folder: string): Promise<BuildOutcome> => {
    const result = await generate_(command);
    if (result === null) return noEngine;
    if (result.code !== 0)
      return {
        ok: false,
        reason: "The Tutors generator stopped before it finished building the course. The last lines it printed are below.",
        detail: lastLines(`${result.stdout}\n${result.stderr}`),
      };
    return { ok: true, folder, generator };
  };
  return {
    build: () => run("build", TUTORS_GENERATOR, BUILD_FOLDER),
    buildWebsite: () => run("website", WEBSITE_GENERATOR, WEBSITE_FOLDER),
    validates: validator !== null,
    async validate(): Promise<GateOutcome> {
      if (validator === null) return null;
      const result = await tutors(["validate", ".", "--format", "json"], validator);
      if (result === null) return noEngine;
      // Exit 0 is clean and 1 is errors; either way the report is on stdout. 3 is a folder it couldn't read.
      const findings = result.code === 0 || result.code === 1 || result.code === 2 ? findingsIn(result.stdout) : null;
      if (findings === null)
        return {
          ok: false,
          reason: "The Tutors command line couldn't check the course, so Studio stopped before going further. The last lines it printed are below.",
          detail: lastLines(`${result.stdout}\n${result.stderr}`),
        };
      return { ok: true, findings };
    },
  };
}
