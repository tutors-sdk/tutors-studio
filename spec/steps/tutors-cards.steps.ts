import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { bundleCards } from "../../scripts/bundle.ts";
import { BUNDLED_CARDS } from "../../src/adapters/tutors-cards/bundled/bundled-tutors-cards.ts";
import { bundledTutorsCardsModule } from "../../src/adapters/tutors-cards/bundled/bundled-tutors-cards-module.ts";
import { expect } from "vitest";
import { NodeFileSystem, nodeCourseFolder } from "../../src/adapters/fs/node/node-fs.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { runHeadlessNew } from "../../src/adapters/cli/headless/headless.ts";
import { runCards } from "../../src/adapters/cli/headless/cards.ts";
import { fileTutorsCards } from "../../src/adapters/tutors-cards/node/node-tutors-cards.ts";
import { SAMPLE_TUTORS_CARDS } from "../../src/adapters/tutors-cards/memory/sample-cards.ts";
import { tutorsCardUseCases, type TutorsCardUseCases } from "../../src/application/use-cases/tutors-cards.ts";
import type { TutorsCardsPort } from "../../src/application/ports/tutors-cards.ts";
import { buildCourseMap } from "../../src/domain/course-map.ts";
import { CARD_SIZES, cardIndex, cardTopics, readTutorsCards, TUTORS_CARDS_URL, type TutorsCards } from "../../src/domain/tutors-cards.ts";

const feature = await loadFeature("spec/features/tutors-cards.feature");

/** A course Studio makes (weeks of a lecture and a lab), at `at`. */
async function newCourse(name: string, weeks: number, at: string) {
  const scratch = mkdtempSync(join(tmpdir(), "studio-tutors-cards-new-"));
  let n = 0;
  await runHeadlessNew(
    (p) => ({ rules: courseRules, newId: () => `plan-${++n}`, makeFolder: nodeCourseFolder(p) }),
    [scratch, "--name", name, "--weeks", String(weeks)],
    () => {},
  );
  mkdirSync(dirname(at), { recursive: true });
  renameSync(join(scratch, readdirSync(scratch)[0]), at);
  rmSync(scratch, { recursive: true, force: true });
}

describeFeature(feature, ({ Background, Rule, AfterEachScenario }) => {
  let dir: string;
  let file: string;
  let port: TutorsCardsPort;
  let cards: TutorsCardUseCases;
  let lines: string[];
  let found: string[];
  let added = "";
  let page = "";
  let online = true;

  AfterEachScenario(() => rmSync(dir, { recursive: true, force: true }));

  const course = () => join(dir, "mobile");
  const run = async (...args: string[]) => {
    lines = [];
    let n = 0;
    cards ??= tutorsCardUseCases({ cards: port, rules: courseRules, newId: () => `plan-${++n}` });
    const code = await runCards({ cards, course: (folder) => new NodeFileSystem(folder) }, args, (line) => lines.push(line));
    found = lines.filter((line) => / \(https:[^)]*\)$/.test(line)).map((line) => line.replace(/ \(https:[^)]*\)$/, ""));
    return code;
  };
  const asks = async () => void (await run());
  const searches = async (_: unknown, words: string) => void (await run("--find", words));
  const adds = async (_: unknown, words: string, topic: string) => {
    await run("--find", words, "--add", course(), topic);
    added = lines.find((line) => line.startsWith("Plan: "))?.replace(/^.* as (\S+)\.$/, "$1") ?? "";
  };
  const sized = async (_: unknown, size: string, words: string) => void (await run("--find", words, "--size", size));
  const addsSized = async (_: unknown, size: string, words: string, topic: string) => {
    await run("--find", words, "--size", size, "--add", course(), topic);
    added = lines.find((line) => line.startsWith("Plan: "))?.replace(/^.* as (\S+)\.$/, "$1") ?? "";
  };
  const holds = (_: unknown, _course: string, at: string, link: string) => {
    expect(added).toBe(at);
    expect(readFileSync(join(course(), at, "weburl"), "utf8").trim()).toBe(link);
  };
  const prints = (_: unknown, line: string) => expect(lines).toContain(line);
  const SEARCHES = "the lecturer searches the Tutors cards for {string}";
  const ADDS = "the lecturer adds the first Tutors card for {string} to {string} of {string}";
  const card = () => readFileSync(join(course(), added, "web.md"), "utf8");

  Background(({ Given, And }) => {
    Given("the Tutors cards harvested from the catalogue", () => {
      dir = mkdtempSync(join(tmpdir(), "studio-tutors-cards-"));
      file = join(dir, "catalogue-cards.json");
      writeFileSync(file, SAMPLE_TUTORS_CARDS);
      online = true;
      const fromFile = fileTutorsCards(file);
      port = { read: () => (online ? fromFile.read() : Promise.reject(new Error("Studio couldn't reach the Tutors cards. Check this computer is online, then try again."))) };
      cards = undefined as unknown as TutorsCardUseCases;
      added = "";
    });
    And("a course of my own, {string}, with {int} weeks", (_, name: string, weeks: number) => newCourse(name, weeks, course()));
  });

  Rule(
    "While a topic of an open course is shown, the Studio shall offer Add a card from Tutors on the topic, which searches the course and topic cards harvested from the Tutors catalogue by name.",
    ({ RuleScenario }) => {
      RuleScenario("A topic's page offers the Tutors cards", ({ Given, Then }) => {
        Given("the page of a topic of an open course", () => {
          const detail = readFileSync("src/ui/components/NodeDetail.svelte", "utf8");
          expect(detail).toContain(`{#if library?.cards && arrange && node.kind === "topic" && !node.excluded}`);
          expect(detail).toContain(`<TutorsCardsPanel cards={library.cards} apply={library.apply} topic={node.path} name={heading} />`);
          expect(readFileSync("src/ui/week-library.ts", "utf8")).toContain("cards: { read: library.tutorsCards, plan: course.cards }");
          expect(readFileSync("src/main.ts", "utf8")).toContain("cards: cardsInto(fs),");
          page = readFileSync("src/ui/components/TutorsCards.svelte", "utf8");
        });
        Then("it shall offer {string} on a topic that students will see", (_, words: string) => expect(page).toContain(`onclick={show}>${words}</button>`));
      });
      RuleScenario("The cards are counted", ({ When, Then }) => {
        When("the lecturer asks for the Tutors cards", asks);
        Then("the command shall print {string}", prints);
      });
    },
  );

  Rule(
    "When the lecturer types words into the Tutors card search, the Studio shall list the course and topic cards whose title or course has a word starting with each word typed, titles that start with the words first, at most 25.",
    ({ RuleScenario }) => {
      RuleScenario("A topic found by the start of its words", ({ When, Then, And }) => {
        When(SEARCHES, searches);
        Then("the first card shall be {string}", (_, line: string) => expect(found[0]).toBe(line));
        And("the command shall print {string}", prints);
      });
      RuleScenario("A course's own card comes before its topics", ({ When, Then, And }) => {
        When(SEARCHES, searches);
        Then("the first card shall be {string}", (_, line: string) => expect(found[0]).toBe(line));
        And("the command shall print {string}", prints);
      });
      RuleScenario("Nothing called that", ({ When, Then }) => {
        When(SEARCHES, searches);
        Then("the command shall say no Tutors card is called {string}", (_, words: string) =>
          expect(lines).toContain(`No Tutors card is called "${words}". Try fewer or shorter words.`),
        );
      });
    },
  );

  Rule(
    "When the lecturer presses Add to this topic on a Tutors card, the Studio shall add a link to that topic whose card has the card's title and summary and whose address is the card's page on Tutors, and save it at once.",
    ({ RuleScenario }) => {
      RuleScenario("A topic card added to week 1", ({ When, Then, And }) => {
        When(ADDS, adds);
        Then("{string} shall hold a link at {string} to {string}", (_, _course: string, at: string, link: string) => {
          expect(added).toBe(at);
          expect(readFileSync(join(course(), at, "weburl"), "utf8").trim()).toBe(link);
        });
        And("its card shall read {string} then {string}", (_, title: string, summary: string) => expect(card()).toBe(`${title}\n\n${summary}\n`));
      });
      RuleScenario("A card only goes into a topic", ({ When, Then }) => {
        When(ADDS, adds);
        Then("the command shall print {string}", prints);
      });
    },
  );

  Rule("The Studio shall copy nothing of a Tutors card's course into a lecturer's course but the card's title, summary, icon and address.", ({ RuleScenario }) => {
    RuleScenario("A course card added keeps its icon and nothing else", ({ When, Then, And }) => {
      When(ADDS, adds);
      Then("the link's folder shall hold only {string} and {string}", (_, a: string, b: string) => expect(readdirSync(join(course(), added)).sort()).toEqual([a, b]));
      And("its card shall start with the icon {string}", (_, icon: string) => expect(card().startsWith(`---\nicon:\n  type: ${icon}\n`)).toBe(true));
    });
    RuleScenario("Each card found names the page it links to", ({ When, Then }) => {
      When(SEARCHES, searches);
      Then("the command shall print {string}", prints);
    });
  });

  Rule(
    "If the Studio can't read the Tutors cards, then the Studio shall say so where the cards are searched, add nothing, and read them again when the lecturer tries again.",
    ({ RuleScenario }) => {
      RuleScenario("Offline, then online", ({ Given, When, Then, And }) => {
        Given("the Tutors cards can't be reached", () => {
          online = false;
        });
        When("the lecturer asks for the Tutors cards", async () => expect(await run()).toBe(1));
        Then("the command shall print {string}", prints);
        And("the cards shall be read once the lecturer tries again online", async () => {
          online = true;
          expect(await run()).toBe(0);
        });
      });
    },
  );

  Rule("If the Tutors cards file is not a card catalogue, then the Studio shall say it can't read it and show no cards.", ({ RuleScenario }) => {
    RuleScenario("Some other JSON", ({ Given, When, Then }) => {
      Given("a cards file that is some other JSON", () => writeFileSync(file, JSON.stringify({ schema: "something-else" })));
      When("the lecturer asks for the Tutors cards", asks);
      Then("the command shall print {string}", prints);
    });
  });

  Rule(
    "While Your library is shown, the Studio shall show the Tutors cards as a registry of its own, each card with its picture or initials, title, summary and course, the most visited courses first, searchable by name.",
    ({ RuleScenario }) => {
      RuleScenario("Your library shows the Tutors cards", ({ Given, Then, And }) => {
        Given("Your library", () => {
          expect(readFileSync("src/ui/components/Library.svelte", "utf8")).toContain("{#if screen.tutorsCards}<TutorsCardShelf read={screen.tutorsCards} {into} />{/if}");
          expect(readFileSync("src/main.ts", "utf8")).toContain("tutorsCards: () => tutorsCards.read(),");
          page = readFileSync("src/ui/components/TutorsCardShelf.svelte", "utf8");
        });
        Then("it shall show the {string} beside the lecturer's library folders", (_, heading: string) =>
          expect(page).toContain(`<h2 id="tutors-cards-shelf-title">${heading}</h2>`),
        );
        And("the first card shall be the most visited course, {string}", (_, title: string) => {
          const cards = (readTutorsCards(readFileSync(file, "utf8")) as { ok: true; cards: TutorsCards }).cards;
          const first = cardIndex(cards).find((entry) => entry.kind === "course");
          expect(first?.card.title).toBe(title);
          expect(page).toContain('index.filter((entry) => entry.kind === (size === "" ? "course" : size))');
        });
      });
    },
  );

  Rule(
    "When the lecturer adds a Tutors card from Your library with a course open, the Studio shall add it as a link to the topic of that course they chose for it, the first topic unless they chose another, and save it at once.",
    ({ RuleScenario }) => {
      let topics: string[] = [];
      RuleScenario("The open course's topics to choose from", ({ When, Then }) => {
        When("Your library is shown with {string} open", async () => {
          const fs = new NodeFileSystem(course());
          topics = cardTopics(buildCourseMap(await courseRules.buildTree(fs), await courseRules.validate(fs))).map((topic) => topic.title);
          expect(readFileSync("src/ui/week-library.ts", "utf8")).toContain("...(course.cards ? { cards: course.cards } : {})");
        });
        Then("a card can go into {string} or {string}", (_, a: string, b: string) => expect(topics).toEqual([a, b]));
      });
      RuleScenario("A card added to the topic chosen", ({ When, Then }) => {
        When(ADDS, adds);
        Then("{string} shall hold a link at {string} to {string}", (_, _course: string, at: string, link: string) => {
          expect(added).toBe(at);
          expect(readFileSync(join(course(), at, "weburl"), "utf8").trim()).toBe(link);
        });
      });
    },
  );

  Rule("The Studio shall carry the Tutors cards harvested from the Tutors catalogue inside itself, so a lecturer searches and adds them with no network.", ({ RuleScenario }) => {
    RuleScenario("The cards inside Studio", ({ When, Then, And }) => {
      let carried: string;
      When("the lecturer asks for the Tutors cards Studio carries", async () => {
        carried = await bundledTutorsCardsModule.read();
      });
      Then("they shall be a card catalogue of more than {int} courses", (_, most: number) => {
        const got = readTutorsCards(carried);
        expect(got.ok && got.cards.courses.length).toBeGreaterThan(most);
      });
      And("the window, the browser preview and the command line shall all read them from inside Studio", () => {
        const main = readFileSync("src/main.ts", "utf8");
        expect(main).toContain("cards: bundledTutorsCards,");
        expect(main).not.toContain("httpTutorsCards");
        expect(readFileSync("src/headless.ts", "utf8")).toContain("from === null ? bundledTutorsCardsModule");
        expect(readFileSync(BUNDLED_CARDS.replace("catalogue-cards.json", "bundled-tutors-cards.ts"), "utf8")).toContain('import("./catalogue-cards.json?url")');
        expect(readFileSync("src-tauri/tauri.conf.json", "utf8")).not.toContain("raw.githubusercontent.com");
      });
    });
    RuleScenario("A newer harvest carried inside Studio", ({ Given, When, Then, And }) => {
      let root: string;
      let harvest: string;
      Given("a newer harvest of {int} courses", (_, courses: number) => {
        root = join(dir, "studio");
        mkdirSync(dirname(join(root, BUNDLED_CARDS)), { recursive: true });
        harvest = join(dir, "newer.json");
        writeFileSync(harvest, SAMPLE_TUTORS_CARDS);
        expect((readTutorsCards(SAMPLE_TUTORS_CARDS) as { ok: true; cards: TutorsCards }).cards.courses).toHaveLength(courses);
      });
      When("it is carried inside Studio", async () => expect(await bundleCards(harvest, root)).toEqual({ courses: 2, changed: true }));
      Then("Studio shall carry {int} course cards", (_, courses: number) => {
        const got = readTutorsCards(readFileSync(join(root, BUNDLED_CARDS), "utf8"));
        expect(got.ok && got.cards.courses.length).toBe(courses);
      });
      And("a file that isn't a card catalogue shall be refused, leaving the cards Studio carries as they were", async () => {
        writeFileSync(harvest, JSON.stringify({ schema: "something-else" }));
        await expect(bundleCards(harvest, root)).rejects.toThrow("isn't a card catalogue");
        expect(readFileSync(join(root, BUNDLED_CARDS), "utf8")).toBe(SAMPLE_TUTORS_CARDS);
      });
    });
  });

  Rule(
    "When the release harness has harvested Tutors cards that differ from the ones the Studio carries, the Studio's cards bot shall open a pull request that carries the new harvest inside the Studio.",
    ({ RuleScenario }) => {
      RuleScenario("The cards bot after each weekly harvest", ({ Given, Then, And }) => {
        let bot: string;
        Given("the cards bot", () => {
          bot = readFileSync(".github/workflows/cards-bot.yml", "utf8").replace(/\r\n/g, "\n");
        });
        Then("it shall run on Mondays after the harness's harvest", () => expect(bot).toContain('cron: "17 8 * * 1"'));
        And("it shall carry the harness's latest harvest inside Studio and open a pull request when the cards changed", () => {
          expect(bot).toContain("pnpm bundle cards\n");
          expect(bot).toContain("if: steps.cards.outputs.changed == 'true'");
          expect(bot).toContain("gh pr create --base main");
          expect(TUTORS_CARDS_URL).toBe("https://raw.githubusercontent.com/tutors-sdk/tutors-release-harness/cards/catalogue-cards.json");
        });
      });
    },
  );

  Rule(
    "When the lecturer chooses a card size in the Tutors cards, the Studio shall show only cards of that size: whole courses, topics, the talks, labs and notes in a topic, or single lab steps.",
    ({ RuleScenario }) => {
      RuleScenario("Cards come in four sizes", ({ Given, Then }) => {
        let pages: string[] = [];
        Given("the Tutors cards on a topic's page and in Your library", () => {
          pages = ["src/ui/components/TutorsCards.svelte", "src/ui/components/TutorsCardShelf.svelte"].map((path) => readFileSync(path, "utf8"));
        });
        Then("each shall offer a card size of {string}, {string}, {string} or {string}", (_, a: string, b: string, c: string, d: string) => {
          expect(CARD_SIZES.map((choice) => choice.label)).toEqual([a, b, c, d]);
          for (const page of pages) {
            expect(page).toContain("<select bind:value={size}>");
            expect(page).toContain("{#each CARD_SIZES as choice (choice.size)}<option value={choice.size}>{choice.label}</option>{/each}");
            expect(page).toContain('size === "" ? null : size');
          }
        });
      });
      RuleScenario("Only lab steps", ({ When, Then, And }) => {
        When("the lecturer searches the {string} Tutors cards for {string}", sized);
        Then("the first card shall be {string}", (_, line: string) => expect(found[0]).toBe(line));
        And("the command shall print {string}", prints);
      });
      RuleScenario("Only topics", ({ When, Then, And }) => {
        When("the lecturer searches the {string} Tutors cards for {string}", sized);
        Then("the first card shall be {string}", (_, line: string) => expect(found[0]).toBe(line));
        And("the command shall print {string}", prints);
      });
    },
  );

  Rule(
    "The Studio shall offer as Tutors cards each talk, lab, note and other part of a topic that has a page of its own on Tutors, and each step of a lab, each named with the topic or lab and the course it comes from.",
    ({ RuleScenario }) => {
      RuleScenario("A lab found before its steps", ({ When, Then, And }) => {
        When(SEARCHES, searches);
        Then("the first card shall be {string}", (_, line: string) => expect(found[0]).toBe(line));
        And("the command shall print {string}", prints);
      });
      RuleScenario("A talk found by its name", ({ When, Then }) => {
        When(SEARCHES, searches);
        Then("the first card shall be {string}", (_, line: string) => expect(found[0]).toBe(line));
      });
    },
  );

  Rule(
    "When the lecturer adds a talk, lab, note or lab step card to a topic, the Studio shall add a link to that page on Tutors whose card says what it is and the course it comes from, and save it at once.",
    ({ RuleScenario }) => {
      const ADDS_SIZED = "the lecturer adds the first {string} Tutors card for {string} to {string} of {string}";
      const ends = (_: unknown, title: string, summary: string) => expect(card().endsWith(`${title}\n\n${summary}\n`)).toBe(true);
      RuleScenario("A lab step added to a topic", ({ When, Then, And }) => {
        When(ADDS_SIZED, addsSized);
        Then("{string} shall hold a link at {string} to {string}", holds);
        And("its card shall end with {string} then {string}", ends);
        And("its card shall start with the icon {string}", (_, icon: string) => expect(card().startsWith(`---\nicon:\n  type: ${icon}\n`)).toBe(true));
      });
      RuleScenario("A talk added to a topic", ({ When, Then, And }) => {
        When(ADDS_SIZED, addsSized);
        Then("{string} shall hold a link at {string} to {string}", holds);
        And("its card shall end with {string} then {string}", ends);
      });
    },
  );
});
