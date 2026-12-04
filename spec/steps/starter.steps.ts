import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { kindOf, validate } from "@tutors/course-rules";
import { NodeFileSystem, nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { createNewCourse, planNewCourse, type NewCourseResult } from "../../src/application/use-cases/new-course.ts";
import { defaultShape, type CourseAnswers } from "../../src/domain/new-course.ts";
import { ICON_DATA } from "../../src/domain/icon-data.ts";
import {
  cardImage,
  findIcons,
  firstWayToStart,
  iconImage,
  KIND_WORDS,
  newItem,
  newTopic,
  pdfProblem,
  pictureProblem,
  STARTER,
  type CardLook,
  type StarterCourse,
  type StarterTopic,
} from "../../src/domain/starter-course.ts";

import { plainKinds } from "../../src/domain/plain-names.ts";
import { cardWord } from "../../src/domain/card-page.ts";
import { courseStanding } from "../../src/domain/course-map.ts";
import { guideSteps, guideWords } from "../../src/domain/guided.ts";
import { moments } from "../../src/application/companion/moments.ts";

const feature = await loadFeature("spec/features/starter.feature");

const bytes = (text: string) => new TextEncoder().encode(text);
/** A tiny PDF: what Tutors needs is the file and its name. */
const pdf = (path: string) => ({ path, bytes: bytes("%PDF-1.4\n%%EOF\n") });
const picture = (path: string): CardLook => ({ kind: "picture", file: { path, bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) } });
const unescape = (text: string) => text.replace(/\\n/g, "\n").replace(/\\"/g, '"');

/** Every string the wizard's words hold, the functions called with a sample. */
function allWords(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return [String((value as (...args: unknown[]) => unknown)("Sample"))];
  if (Array.isArray(value)) return value.flatMap(allWords);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(allWords);
  return [];
}

describeFeature(feature, ({ Rule, BeforeEachScenario, AfterEachScenario }) => {
  let disk: string;
  let starter: StarterCourse;
  let result: NewCourseResult | null;
  let summary: string;

  BeforeEachScenario(() => {
    disk = mkdtempSync(join(tmpdir(), "studio-starter-"));
    starter = { look: { kind: "usual" }, topics: [] };
    result = null;
    summary = "";
  });
  AfterEachScenario(() => rmSync(disk, { recursive: true, force: true }));

  const course = (...parts: string[]) => join(disk, "programming-one", ...parts);
  const topic = (title: string): StarterTopic => starter.topics.find((candidate) => candidate.title === title)!;
  const slidesIn = (title: string) => topic(title).items.find((item) => item.kind === "slides")!;

  const topicsAre = (_: unknown, titles: string) => void (starter.topics = titles.split(",").map((title, n) => ({ ...newTopic(n + 1), title: title.trim() })));
  const creates = async (_: unknown, name: string) => {
    const answers: CourseAnswers = { name, lecturer: "", weeks: starter.topics.length, shape: defaultShape, project: false, starter };
    const planned = planNewCourse(courseRules, answers, () => "plan");
    if (planned.ok) summary = planned.plan.summary;
    result = await createNewCourse({ rules: courseRules, newId: () => "plan", makeFolder: nodeCourseFolder(disk) }, answers);
  };
  const holds = (_: unknown, path: string) => expect(existsSync(course(path))).toBe(true);
  const begins = (_: unknown, path: string, start: string) => expect(readFileSync(course(path), "utf-8").startsWith(unescape(start))).toBe(true);
  const readAs = (_: unknown, path: string, kind: string) => {
    expect(existsSync(course(path))).toBe(true);
    expect(kindOf(path.slice(path.lastIndexOf("/") + 1))).toBe(kind);
  };
  const addItem = (title: string, kind: "lab-sheet" | "link", item: Partial<ReturnType<typeof newItem>>) => topic(title).items.push({ ...newItem(kind), ...item });

  Rule(
    "While the lecturer is not in Advanced mode, the Studio shall open New course on the starter wizard, with a way to the other ways of starting a course.",
    ({ RuleScenario }) => {
      RuleScenario("A lecturer keeping it simple", ({ Then, And }) => {
        Then("New course shall open on {string} when Advanced mode is off", (_, way: string) => expect(firstWayToStart(false)).toBe(way));
        And("the wizard shall offer {string}", (_, words: string) => expect(STARTER.more).toBe(words));
      });
      RuleScenario("A power user", ({ Then, And }) => {
        Then("New course shall open on {string} when Advanced mode is on", (_, way: string) => expect(firstWayToStart(true)).toBe(way));
        And("the other ways shall offer {string}", (_, words: string) => expect(STARTER.simple).toBe(words));
      });
    },
  );

  Rule(
    "When the lecturer creates a course in the starter wizard, the Studio shall make each topic a folder at the top level of the course, titled as its card, with no weeks or units.",
    ({ RuleScenario }) => {
      RuleScenario("Three topics", ({ Given, When, Then, And }) => {
        Given("the lecturer's topics are {string}", topicsAre);
        When("the lecturer creates {string} in the wizard", creates);
        Then("the plan shall say {string}", (_, words: string) => expect(summary).toBe(words));
        And("the course shall have the topic folders {string}", (_, folders: string) =>
          expect(readdirSync(course()).filter((name) => name.startsWith("topic-"))).toEqual(folders.split(", ")),
        );
        And("{string} shall begin {string}", begins);
        And("the course shall have no unit folders", () => {
          const walk = (dir: string): string[] =>
            readdirSync(dir, { withFileTypes: true })
              .filter((entry) => entry.isDirectory())
              .flatMap((entry) => [entry.name, ...walk(join(dir, entry.name))]);
          expect(walk(course()).filter((name) => name.startsWith("unit") || name.startsWith("side"))).toEqual([]);
        });
      });
    },
  );

  Rule(
    "When the lecturer gives a card a picture in the starter wizard, the Studio shall copy the picture into that card's folder, so Tutors shows it on the card.",
    ({ RuleScenario }) => {
      RuleScenario("A topic, its slides and the course each with a picture", ({ Given, And, When, Then }) => {
        Given("the lecturer's topics are {string}", topicsAre);
        And("the topic {string} has the picture {string}", (_, title: string, name: string) => void (topic(title).look = picture(name)));
        And("the slides in {string} have the picture {string}", (_, title: string, name: string) => void (slidesIn(title).look = picture(name)));
        And("the course has the picture {string}", (_, name: string) => void (starter.look = picture(name)));
        When("the lecturer creates {string} in the wizard", creates);
        Then("the course shall hold the pictures {string}", (_, paths: string) => paths.split(", ").forEach((path) => holds(_, path)));
        And("{string} shall have no icon", (_, path: string) => expect(readFileSync(course(path), "utf-8")).not.toMatch(/^icon:/m));
      });
    },
  );

  Rule(
    "When the lecturer gives a card an icon in the starter wizard, the Studio shall write the icon's Iconify name into that card's settings and leave no picture beside it.",
    ({ RuleScenario }) => {
      RuleScenario("A topic and the course with icons", ({ Given, And, When, Then }) => {
        Given("the lecturer's topics are {string}", topicsAre);
        And("the topic {string} has the icon {string}", (_, title: string, icon: string) => void (topic(title).look = { kind: "icon", icon }));
        And("the course has the icon {string}", (_, icon: string) => void (starter.look = { kind: "icon", icon }));
        When("the lecturer creates {string} in the wizard", creates);
        Then("the settings of {string} shall set the icon {string}", (_, path: string, icon: string) =>
          expect(readFileSync(course(path), "utf-8")).toMatch(new RegExp(`^---\\nicon:\\n  type: "${icon}"\\n---\\n`)),
        );
        And("{string} shall set the icon {string}", (_, path: string, icon: string) =>
          expect(readFileSync(course(path), "utf-8")).toMatch(new RegExp(`^icon:\\n  type: "${icon}"\\n`)),
        );
        And("{string} shall hold no picture", (_, path: string) => expect(readdirSync(course(path)).filter((name) => /\.(png|jpe?g|gif|svg)$/.test(name))).toEqual([]));
      });
    },
  );

  Rule("When the lecturer adds slides with a PDF to a topic in the starter wizard, the Studio shall make a talk in that topic holding that one PDF.", ({ RuleScenario }) => {
    RuleScenario("Slides for the first lecture", ({ Given, And, When, Then }) => {
      Given("the lecturer's topics are {string}", topicsAre);
      And(
        "the slides in {string} are titled {string} with the PDF {string}",
        (_, title: string, called: string, name: string) => void Object.assign(slidesIn(title), { title: called, pdf: pdf(name) }),
      );
      When("the lecturer creates {string} in the wizard", creates);
      Then("the course shall hold {string}", holds);
      And("{string} shall begin {string}", begins);
      And("Tutors shall read {string} as a {string}", readAs);
    });
  });

  Rule("The Studio shall offer the starter wizard's icons as pictures that can be searched by word, drawn without a network.", ({ RuleScenario }) => {
    RuleScenario("Finding a book", ({ Then, And }) => {
      Then("searching the icons for {string} shall find {string}", (_, words: string, name: string) => expect(findIcons(words).map((icon) => icon.name)).toContain(name));
      And("searching the icons for {string} shall find nothing", (_, words: string) => expect(findIcons(words)).toEqual([]));
      And("every icon shall be drawn from its own SVG, with no web address", () => {
        expect(ICON_DATA.length).toBeGreaterThan(40);
        for (const icon of ICON_DATA) {
          expect(iconImage(icon.name)).toMatch(/^data:image\/svg\+xml/);
          expect(icon.body).not.toMatch(/(href|src)="https?:/);
        }
      });
    });
  });

  Rule(
    "When the lecturer adds a lab sheet with a PDF to a topic in the starter wizard, the Studio shall make a tutorial in that topic holding that one PDF, which Tutors opens as the lab.",
    ({ RuleScenario }) => {
      RuleScenario("A lab sheet", ({ Given, And, When, Then }) => {
        Given("the lecturer's topics are {string}", topicsAre);
        And(
          "the topic {string} has a lab sheet titled {string} with the PDF {string}",
          (_, title: string, called: string, name: string) => void addItem(title, "lab-sheet", { title: called, pdf: pdf(name) }),
        );
        When("the lecturer creates {string} in the wizard", creates);
        Then("the course shall hold {string}", holds);
        And("Tutors shall read {string} as a {string}", readAs);
      });
    },
  );

  Rule("When the lecturer adds a link to a topic in the starter wizard, the Studio shall make a web link in that topic that opens the web address given.", ({ RuleScenario }) => {
    RuleScenario("A link to the documentation", ({ Given, And, When, Then }) => {
      Given("the lecturer's topics are {string}", topicsAre);
      And("the topic {string} has a link titled {string} to {string}", (_, title: string, called: string, url: string) => void addItem(title, "link", { title: called, url }));
      When("the lecturer creates {string} in the wizard", creates);
      Then("{string} shall begin {string}", begins);
      And("Tutors shall read {string} as a {string}", readAs);
    });
  });

  Rule(
    "If the lecturer gives slides or a lab sheet a file that is not a PDF, or a card a file that is not a picture, then the Studio shall refuse the file and say what to choose instead.",
    ({ RuleScenario }) => {
      RuleScenario("PowerPoint as slides", ({ Then }) => {
        Then("the slides {string} shall be refused, saying {string} then {string}", (_, name: string, file: string, words: string) =>
          expect(pdfProblem(pdf(name))).toBe(`"${file}" ${words}`),
        );
      });
      RuleScenario("A PDF as a picture", ({ Then }) => {
        Then("the picture {string} shall be refused, saying {string} then {string}", (_, name: string, file: string, words: string) =>
          expect(pictureProblem(pdf(name))).toBe(`"${file}" ${words}`),
        );
      });
    },
  );

  Rule("If a topic or a card has no title, or a link has no web address, then the Studio shall name what to fill in instead of creating the course.", ({ RuleScenario }) => {
    RuleScenario("An untitled topic and a link with no address", ({ Given, And, When, Then }) => {
      Given("the lecturer's topics are {string}", topicsAre);
      And("the topic {string} has a link titled {string} to {string}", (_, title: string, called: string, url: string) => void addItem(title, "link", { title: called, url }));
      When("the lecturer creates {string} in the wizard", creates);
      Then("nothing shall have been created", () => {
        expect(result?.ok).toBe(false);
        expect(existsSync(course())).toBe(false);
      });
      And("the wizard shall say {string} and {string}", (_, first: string, second: string) =>
        expect(result?.ok === false && result.problems.map((p) => p.message)).toEqual(expect.arrayContaining([first, second])),
      );
    });
  });

  Rule("The Studio shall show every card in the starter wizard with its picture, its icon, or the usual icon for its kind, as Tutors shows it.", ({ RuleScenario }) => {
    RuleScenario("Three kinds of card", ({ Then, And }) => {
      Then("a card with the picture {string} shall show it as a PNG picture", (_, name: string) => expect(cardImage(picture(name), "topic")).toMatch(/^data:image\/png;base64,/));
      And("a card with the icon {string} shall show that icon", (_, icon: string) => expect(cardImage({ kind: "icon", icon }, "topic")).toBe(iconImage(icon)));
      And("a lab sheet with no picture or icon shall show {string}", (_, icon: string) => expect(cardImage({ kind: "usual" }, "lab-sheet")).toBe(iconImage(icon)));
    });
  });

  Rule("The Studio shall make a starter course that checks with no errors once each set of slides has its PDF.", ({ RuleScenario }) => {
    RuleScenario("A small course, complete", ({ Given, And, When, Then }) => {
      Given("the lecturer's topics are {string}", topicsAre);
      And("each topic's slides have a PDF", () => starter.topics.forEach((each) => (slidesIn(each.title).pdf = pdf(`${each.title}.pdf`))));
      And(
        "the topic {string} has a lab sheet titled {string} with the PDF {string}",
        (_, title: string, called: string, name: string) => void addItem(title, "lab-sheet", { title: called, pdf: pdf(name) }),
      );
      And("the topic {string} has a link titled {string} to {string}", (_, title: string, called: string, url: string) => void addItem(title, "link", { title: called, url }));
      When("the lecturer creates {string} in the wizard", creates);
      Then("the course shall check with no errors", async () => {
        expect(result?.ok).toBe(true);
        const findings = await validate(new NodeFileSystem(course()));
        expect(findings.filter((finding) => finding.severity === "error")).toEqual([]);
      });
    });
  });

  Rule("The Studio shall speak of topics, never weeks, in the starter wizard.", ({ RuleScenario }) => {
    RuleScenario("Every word on the wizard", ({ Then }) => {
      Then("no word the wizard says shall mention a week", () => {
        const words = [...allWords(STARTER), ...allWords(KIND_WORDS)];
        expect(words.length).toBeGreaterThan(20);
        expect(words.filter((line) => /week/i.test(line))).toEqual([]);
      });
    });
  });

  Rule("The Studio shall call a topic a topic, never a week, wherever it names one to the lecturer outside dates and calendars.", ({ RuleScenario }) => {
    RuleScenario("The course home, the add form, a card, the guide and the helper", ({ Then, And }) => {
      Then("the word for a topic folder shall be {string}", (_, word: string) => expect(plainKinds.find((plain) => plain.kind === "topic")?.word).toBe(word));
      And("a topic's card shall be called {string}", (_, word: string) => expect(cardWord("topic")).toBe(word));
      And("the course home shall say {string}", (_, line: string) => expect(courseStanding(0, { a: "written", b: "empty", c: "not-written" }).line).toBe(line));
      And("the guide shall ask {string}", (_, heading: string) =>
        expect(guideWords(guideSteps([{ path: "topic-01", title: "Topic 1", named: false, items: [] }])[0]).heading).toBe(heading),
      );
      And("the helper shall say {string} when a course is made", (_, words: string) => expect(moments.find((moment) => moment.id === "created")?.say({} as never)).toBe(words));
    });
  });

  Rule(
    "When the lecturer gives a card in a topic a line about it in the starter wizard, the Studio shall write the line under the card's title on its page, where Tutors shows it on the card.",
    ({ RuleScenario }) => {
      RuleScenario("Slides and a link, each with its line", ({ Given, When, Then, And }) => {
        Given("the lecturer's topics are {string}", topicsAre);
        And(
          "the slides in {string} are titled {string} with the line {string}",
          (_, title: string, called: string, line: string) => void Object.assign(slidesIn(title), { title: called, summary: line }),
        );
        And(
          "{string} has a link {string} to {string} with the line {string}",
          (_, title: string, called: string, url: string, line: string) => void addItem(title, "link", { title: called, url, summary: line }),
        );
        When("the lecturer creates {string} in the wizard", creates);
        Then("{string} shall begin {string}", begins);
        And("{string} shall begin {string}", begins);
        And("each card in step 3 shall ask for {string}", (_, words: string) => {
          expect(STARTER.items.summary).toBe(words);
          expect(readFileSync("src/ui/components/StarterWizard.svelte", "utf8")).toContain("bind:value={item.summary}");
        });
      });
    },
  );
});
