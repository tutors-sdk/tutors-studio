// Written by `pnpm bundle pins` from tutors-bundle.json. Change that file, not this one.
//
// The Tutors tools program bundled beside Studio (ADRs 0044, 0085): the npm Tutors program, which builds a course
// for the reader or as a website and checks it, with Studio's own command line, made into one Node single executable
// so a lecturer needs no Node. `pnpm bundle tools` bundles this file with the `tutors` package package.json pins
// (the release's own program) and Studio's command line (src/headless.ts), which the installed `tutors-studio`
// command runs as `studio` (ADR 0053). Every other command is the Tutors program's: build, website, validate.
import process from "node:process";
import { runTutors } from "tutors";

const command = process.argv[2];
if (command === "studio") {
  // Studio's command line reads process.argv after the program's own name.
  process.argv.splice(2, 1);
  await import("../src/headless.ts");
} else if (command === "--version") {
  console.log("tutors-tools: Tutors 18.1.0, tutors@5.5.0 on Node 26.13.0, from tutors-sdk/tutors-mono-repo@6fe4c94");
} else {
  process.exitCode = await runTutors(process.argv.slice(2));
}
