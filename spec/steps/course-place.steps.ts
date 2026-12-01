import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { courseParent } from "../../src/application/use-cases/course-place.ts";
import { createNewCourse } from "../../src/application/use-cases/new-course.ts";
import { defaultShape, whereLine } from "../../src/domain/new-course.ts";

const feature = await loadFeature("spec/features/course-place.feature");

describeFeature(feature, ({ Rule, BeforeEachScenario, AfterEachScenario }) => {
  let disk: string;
  let home: string | null;
  let picks: string | null;
  let asked: string[];
  let made: boolean | null;

  BeforeEachScenario(() => {
    disk = mkdtempSync(join(tmpdir(), "studio-place-"));
    home = null;
    picks = null;
    asked = [];
    made = null;
  });
  AfterEachScenario(() => rmSync(disk, { recursive: true, force: true }));

  const at = (name: string) => {
    const folder = join(disk, name);
    mkdirSync(folder, { recursive: true });
    return folder;
  };
  const homeIs = (_: unknown, name: string) => void (home = at(name));
  const noHome = () => void (home = null);
  /** Every create path asks courseParent for its place, then makes the course's own folder inside it. */
  const create = async (name: string, example: string, elsewhere?: string) => {
    const parent = await courseParent(
      {
        home: async () => home,
        setHome: async (folder) => void (home = folder),
        choose: async (title) => (asked.push(title), picks),
      },
      elsewhere,
    );
    if (parent === null) return void (made = false);
    const answers = { name, lecturer: "", weeks: 12, shape: defaultShape, project: false, example };
    made = (await createNewCourse({ rules: courseRules, newId: () => "plan", makeFolder: nodeCourseFolder(parent) }, answers)).ok;
  };
  const creates = (_: unknown, name: string, example: string) => create(name, example);
  const holds = (_: unknown, folder: string, course: string) => {
    expect(made).toBe(true);
    expect(existsSync(join(disk, folder, course, "course.md"))).toBe(true);
  };

  Rule(
    "While a home folder is set, the Studio shall make each new course in a folder named after the course inside the home folder, without asking for a folder.",
    ({ RuleScenario }) => {
      RuleScenario("Create course goes straight to the home folder", ({ Given, When, Then, And }) => {
        Given("Studio's home folder is a folder called {string}", homeIs);
        When("the lecturer creates {string} from the reference course {string}", creates);
        Then("no folder chooser shall have opened", () => expect(asked).toEqual([]));
        And("{string} shall hold a course folder {string}", holds);
      });
    },
  );

  Rule(
    "When a lecturer creates a course while no home folder is set, the Studio shall ask for a folder once, keep it as the home folder, and make the course's folder inside it.",
    ({ RuleScenario }) => {
      RuleScenario("The first course sets home", ({ Given, And, When, Then }) => {
        Given("Studio has no home folder", noHome);
        And("the lecturer would pick a folder called {string}", (_, name: string) => void (picks = at(name)));
        When("the lecturer creates {string} from the reference course {string}", creates);
        Then("the folder chooser shall have opened once, asking {string}", (_, title: string) => expect(asked).toEqual([title]));
        And("Studio's home folder shall be {string}", (_, name: string) => expect(home).toBe(join(disk, name)));
        And("{string} shall hold a course folder {string}", holds);
      });
    },
  );

  Rule(
    "When the lecturer chooses Put it somewhere else on New course and picks a folder, the Studio shall make that course's folder there and leave the home folder as it is.",
    ({ RuleScenario }) => {
      RuleScenario("One course somewhere else", ({ Given, When, Then, And }) => {
        Given("Studio's home folder is a folder called {string}", homeIs);
        When(
          "the lecturer puts the course in a folder called {string} and creates {string} from the reference course {string}",
          (_, folder: string, name: string, example: string) => create(name, example, at(folder)),
        );
        Then("{string} shall hold a course folder {string}", holds);
        And("Studio's home folder shall be {string}", (_, name: string) => expect(home).toBe(join(disk, name)));
        And("{string} shall hold nothing", (_, name: string) => expect(readdirSync(join(disk, name))).toEqual([]));
      });
    },
  );

  Rule("The Studio shall name, on New course's last step, the folder it will make for the course.", ({ RuleScenario }) => {
    RuleScenario("A Windows home folder", ({ Then }) => {
      Then("New course shall say {string} for {string} with home {string}", (_, line: string, name: string, folder: string) => expect(whereLine(folder, { name })).toBe(line));
    });
    RuleScenario("No home folder yet", ({ Then }) => {
      Then("New course shall say {string} for {string} with no home", (_, line: string, name: string) => expect(whereLine(null, { name })).toBe(line));
    });
  });

  Rule("If the lecturer cancels the folder chooser while no home folder is set, then the Studio shall create nothing and keep no home folder.", ({ RuleScenario }) => {
    RuleScenario("Cancelled", ({ Given, And, When, Then }) => {
      Given("Studio has no home folder", noHome);
      And("the lecturer would cancel the folder chooser", () => void (picks = null));
      When("the lecturer creates {string} from the reference course {string}", creates);
      Then("nothing shall have been created", () => {
        expect(made).toBe(false);
        expect(readdirSync(disk)).toEqual([]);
      });
      And("Studio shall still have no home folder", () => expect(home).toBeNull());
    });
  });
});
