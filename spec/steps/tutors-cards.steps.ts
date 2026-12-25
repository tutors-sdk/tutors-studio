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
import { withoutCredentials } from "../../src/domain/credentials.ts";
import { CARRIED_CONTENT } from "../../src/adapters/tutors-content/node/node-tutors-content.ts";
import { SAMPLE_TUTORS_CARDS } from "../../src/adapters/tutors-cards/memory/sample-cards.ts";
import { memoryTutorsContent } from "../../src/adapters/tutors-content/memory/memory-tutors-content.ts";
import { SAMPLE_TUTORS_CONTENT, SAMPLE_TUTORS_FILES } from "../../src/adapters/tutors-content/memory/sample-content.ts";
import { tutorsCardUseCases, type TutorsCardUseCases } from "../../src/application/use-cases/tutors-cards.ts";
import type { TutorsCardsPort } from "../../src/application/ports/tutors-cards.ts";
import { buildCourseMap } from "../../src/domain/course-map.ts";
import { CARD_SIZES, cardIndex, cardTopics, findCards, pickCard, readTutorsCards, TUTORS_CARDS_URL, type CardPick, type TutorsCards } from "../../src/domain/tutors-cards.ts";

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
  let content = memoryTutorsContent(SAMPLE_TUTORS_CONTENT, SAMPLE_TUTORS_FILES);

  AfterEachScenario(() => rmSync(dir, { recursive: true, force: true }));

  const course = () => join(dir, "mobile");
  const run = async (...args: string[]) => {
    lines = [];
    let n = 0;
    cards ??= tutorsCardUseCases({ cards: port, content, rules: courseRules, newId: () => `plan-${++n}`, today: () => "2026-12-03" });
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
  const holds = (_: unknown, _course: string, path: string, start: string) => expect(readFileSync(join(course(), path), "utf8").startsWith(start)).toBe(true);
  const HOLDS = "{string} shall hold {string} starting {string}";
  const SERVED = "its file {string} shall be the one its course's site serves, {string}";
  const served = (_: unknown, path: string, bytes: string) => expect(readFileSync(join(course(), path), "utf8")).toBe(bytes);
  const prints = (_: unknown, line: string) => expect(lines).toContain(line);
  const SEARCHES = "the lecturer searches the Tutors cards for {string}";
  const ADDS = "the lecturer adds the first Tutors card for {string} to {string} of {string}";
  const ADDS_SIZED = "the lecturer adds the first {string} Tutors card for {string} to {string} of {string}";
  /** The open course's topics, by title, as Your library offers them for a pick. */
  const topicsOf = async () => {
    const fs = new NodeFileSystem(course());
    return cardTopics(buildCourseMap(await courseRules.buildTree(fs), await courseRules.validate(fs)));
  };
  /** Every file in the course, for showing nothing was written. */
  const filesIn = (at: string): string[] =>
    readdirSync(at, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesIn(join(at, entry.name)).map((p) => `${entry.name}/${p}`) : [entry.name]));

  Background(({ Given, And }) => {
    Given("the Tutors cards harvested from the catalogue", () => {
      dir = mkdtempSync(join(tmpdir(), "studio-tutors-cards-"));
      file = join(dir, "catalogue-cards.json");
      writeFileSync(file, SAMPLE_TUTORS_CARDS);
      online = true;
      const fromFile = fileTutorsCards(file);
      port = { read: () => (online ? fromFile.read() : Promise.reject(new Error("Studio couldn't reach the Tutors cards. Check this computer is online, then try again."))) };
      cards = undefined as unknown as TutorsCardUseCases;
      content = memoryTutorsContent(SAMPLE_TUTORS_CONTENT, SAMPLE_TUTORS_FILES);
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
      RuleScenario("Each card found names its page on Tutors", ({ When, Then }) => {
        When(SEARCHES, searches);
        Then("the command shall print {string}", prints);
      });
    },
  );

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
          expect(readFileSync("src/ui/components/Library.svelte", "utf8")).toContain(
            "{#if screen.tutorsCards}<TutorsCardShelf read={screen.tutorsCards} {into} bind:picks={cardPicks} />{/if}",
          );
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
      Given("a newer harvest of {int} courses, with their content beside it", (_, courses: number) => {
        root = join(dir, "studio");
        mkdirSync(dirname(join(root, BUNDLED_CARDS)), { recursive: true });
        harvest = join(dir, "newer.json");
        writeFileSync(harvest, SAMPLE_TUTORS_CARDS);
        mkdirSync(join(dir, "content"));
        for (const [id, json] of Object.entries(SAMPLE_TUTORS_CONTENT)) writeFileSync(join(dir, "content", `${id}.json`), json);
        expect((readTutorsCards(SAMPLE_TUTORS_CARDS) as { ok: true; cards: TutorsCards }).cards.courses).toHaveLength(courses);
      });
      When("it is carried inside Studio", async () => expect(await bundleCards(harvest, root)).toEqual({ courses: 2, contents: 2, changed: true }));
      Then("Studio shall carry {int} course cards and the writing of both courses", (_, courses: number) => {
        const got = readTutorsCards(readFileSync(join(root, BUNDLED_CARDS), "utf8"));
        expect(got.ok && got.cards.courses.length).toBe(courses);
        expect(readdirSync(join(root, CARRIED_CONTENT)).sort()).toEqual(["full-stack-web.json", "intro-databases.json"]);
        expect(readFileSync(join(root, CARRIED_CONTENT, "intro-databases.json"), "utf8")).toBe(SAMPLE_TUTORS_CONTENT["intro-databases"]);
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
        And("it shall carry the harness's latest harvest and its content inside Studio and open a pull request when either changed", () => {
          expect(bot).toContain("pnpm bundle cards\n");
          expect(bot).toContain("git add src/adapters/tutors-cards/bundled src/adapters/tutors-content/bundled");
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
    "While Your library is shown with a course open, the Studio shall show on the left the Tutors cards picked for that course under the topic each is going to, each with a choice of the course's topics and Remove.",
    ({ RuleScenario }) => {
      RuleScenario("The picked cards on the left", ({ Given, Then, And }) => {
        let topics: string[] = [];
        Given("Your library with {string} open", async () => {
          topics = (await topicsOf()).map((topic) => topic.title);
          page = readFileSync("src/ui/components/Library.svelte", "utf8").replace(/\r\n/g, "\n");
        });
        Then("the cards picked for it shall be shown on the left, beside the library", () => {
          expect(page).toContain(
            '<main class="start library" class:with-picks={showsPicks}>\n  {#if showsPicks && into}<TutorsCardPicks {into} bind:picks={cardPicks} />{/if}\n  <div class="panel">',
          );
          expect(page).toContain("grid-template-columns: minmax(260px, 340px) minmax(0, 640px);");
          const picks = readFileSync("src/ui/components/TutorsCardPicks.svelte", "utf8");
          expect(picks).toContain('<h2 id="picked-cards-title">Picked for {into.name}</h2>');
          expect(picks).toContain("aria-label={`Remove ${pick.entry.card.title}`}");
        });
        And("each picked card can go into {string} or {string}", (_, a: string, b: string) => expect(topics).toEqual([a, b]));
      });
    },
  );

  Rule(
    "When the lecturer presses Pick on a Tutors card in Your library with a course open, the Studio shall put it in the picked cards under the course's first topic, take it out again when they press it a second time, and write nothing to the course.",
    ({ RuleScenario }) => {
      RuleScenario("Picked, then picked again", ({ Given, When, Then, And }) => {
        let topics: Awaited<ReturnType<typeof topicsOf>> = [];
        let picks: CardPick[] = [];
        let before: string[] = [];
        let entry: ReturnType<typeof findCards>[number];
        Given("Your library with {string} open", async () => {
          topics = await topicsOf();
          before = filesIn(course());
        });
        When("the lecturer picks the Tutors card for {string}", async (_, words: string) => {
          const read = await fileTutorsCards(file).read();
          const got = readTutorsCards(read) as { ok: true; cards: TutorsCards };
          entry = findCards(cardIndex(got.cards), words, 1)[0];
          picks = pickCard(picks, entry, topics);
        });
        Then("it shall be going to {string}", (_, title: string) => {
          expect(picks).toHaveLength(1);
          expect(topics.find((topic) => topic.path === picks[0].topic)?.title).toBe(title);
        });
        And("picking it again shall take it out, with nothing written to {string}", () => {
          expect(pickCard(picks, entry, topics)).toEqual([]);
          expect(filesIn(course())).toEqual(before);
          expect(readFileSync("src/ui/components/TutorsCardShelf.svelte", "utf8")).toContain("aria-pressed={isPicked(entry)}");
        });
      });
    },
  );

  Rule(
    "When the lecturer presses Add on the picked cards, the Studio shall copy each picked card into the topic it is going to, in the course's order, save it at once, and say how many cards went into each topic.",
    ({ RuleScenario }) => {
      RuleScenario("Two picks added together", ({ When, Then, And }) => {
        When(
          "the lecturer adds the picked Tutors cards {string} to {string} and {string} to {string} of {string}",
          async (_, first: string, firstTopic: string, second: string, secondTopic: string) =>
            void (await run("--into", course(), "--pick", first, firstTopic, "--pick", second, secondTopic)),
        );
        Then("the command shall print {string}", prints);
        And(HOLDS, holds);
      });
    },
  );

  Rule(
    "When the lecturer adds a topic, talk, lab, note or lab step card to a topic, the Studio shall copy that card's writing and files into the topic as the course's own: a topic's talks, labs and notes join the topic, a talk, lab or note goes in under the next free number of its kind, a lab step as a lab of its own, and Borrowed material says where it came from.",
    ({ RuleScenario }) => {
      RuleScenario("A topic card's talks and labs join the topic", ({ When, Then, And }) => {
        When(ADDS, adds);
        Then("the command shall print {string}", prints);
        And(HOLDS, holds);
        And(SERVED, served);
        And("Borrowed material shall say it came from {string} on Tutors", (_, from: string) => {
          const credits = filesIn(course())
            .map((path) => readFileSync(join(course(), path), "utf8"))
            .find((text) => text.startsWith("# Borrowed material"));
          expect(credits).toContain(`| SQL queries | ${from} | 2026-12-03 |`);
        });
      });
      RuleScenario("A lab step becomes a lab of its own", ({ When, Then, And }) => {
        When(ADDS_SIZED, addsSized);
        Then(HOLDS, holds);
        And(SERVED, served);
        And("only the step's own picture shall have been downloaded", () =>
          expect(content.downloaded).toEqual(["https://intro-databases.netlify.app/topic-01/joins-lab/img/orders.png"]),
        );
      });
      RuleScenario("A card only goes into a topic", ({ When, Then }) => {
        When(ADDS, adds);
        Then("the command shall print {string}", prints);
      });
    },
  );

  Rule(
    "The Studio shall carry the writing of each Tutors card's course inside itself, and download a card's pictures, PDFs and archives from its course's site only when the card is added.",
    ({ RuleScenario }) => {
      RuleScenario("The writing inside Studio, the files from the course's site", ({ Given, Then, And }) => {
        let main = "";
        Given("the window, the browser preview and the command line", () => {
          main = readFileSync("src/main.ts", "utf8");
        });
        Then("each shall read a course's writing from inside Studio", () => {
          expect(main).toContain("content: bundledTutorsContent(downloadBytes),");
          expect(readFileSync("src/adapters/tutors-content/bundled/bundled-tutors-content.ts", "utf8")).toContain('import.meta.glob("./content/*.json", { query: "?url"');
          expect(readFileSync("src/headless.ts", "utf8")).toContain("folderTutorsContent(");
        });
        And("the window may download only from Tutors courses' Netlify sites", () => {
          const capability = JSON.parse(readFileSync("src-tauri/capabilities/default.json", "utf8")) as {
            permissions: (string | { identifier: string; allow: { url: string }[] })[];
          };
          const http = capability.permissions.find((permission) => typeof permission === "object" && permission.identifier === "http:default") as { allow: { url: string }[] };
          expect(http.allow.map((rule) => rule.url).filter((url) => url.startsWith("https:"))).toEqual(["https://*.netlify.app/*"]);
        });
      });
      RuleScenario("Nothing is downloaded until a card is added", ({ When, Then }) => {
        When(SEARCHES, searches);
        Then("nothing shall have been downloaded", () => expect(content.downloaded).toEqual([]));
      });
    },
  );

  Rule("If a file of a Tutors card can't be downloaded when the card is added, then the Studio shall add the card without that file and name it.", ({ RuleScenario }) => {
    RuleScenario("A PDF the course's site no longer has", ({ When, Then, And }) => {
      When(ADDS, adds);
      Then("the command shall print {string}", prints);
      And(HOLDS, holds);
    });
  });

  Rule("If the lecturer adds a whole course card to a topic, then the Studio shall add nothing and say to pick its topics, talks or labs instead.", ({ RuleScenario }) => {
    RuleScenario("A whole course", ({ When, Then }) => {
      When(ADDS, adds);
      Then("the command shall print {string}", prints);
    });
  });

  Rule(
    "When a harvest of Tutors cards is carried inside it, the Studio shall put a placeholder in place of each AWS key and of the password in each address that the courses' writing prints.",
    ({ RuleScenario }) => {
      RuleScenario("A course that prints its keys", ({ Given, When, Then, And }) => {
        const key = `AKIA${"Q7".repeat(8)}`;
        const secret = "s3cr3t/".repeat(6);
        const password = "ab".repeat(4);
        const root = () => join(dir, "studio");
        const harvest = () => join(dir, "newer.json");
        Given("a harvest whose course prints an AWS key and a database address with its password", () => {
          mkdirSync(dirname(join(root(), BUNDLED_CARDS)), { recursive: true });
          mkdirSync(join(dir, "content"));
          writeFileSync(harvest(), SAMPLE_TUTORS_CARDS);
          const course = JSON.parse(SAMPLE_TUTORS_CONTENT["intro-databases"]) as { files: Record<string, string> };
          course.files["course.md"] = `# Databases\n\naws_access_key_id=${key}\naws_secret_access_key=${secret}\n\ndb=postgres://ada:${password}@db.example.com:5432/app\n`;
          writeFileSync(join(dir, "content", "intro-databases.json"), JSON.stringify(course));
        });
        When("that harvest is carried inside Studio", async () => void (await bundleCards(harvest(), root())));
        Then("the writing Studio carries shall hold placeholders and neither the key nor the password", () => {
          const carried = readFileSync(join(root(), CARRIED_CONTENT, "intro-databases.json"), "utf8");
          const page = (JSON.parse(carried) as { files: Record<string, string> }).files["course.md"];
          expect(page).toBe(
            "# Databases\n\naws_access_key_id=YOUR_ACCESS_KEY_ID\naws_secret_access_key=YOUR_SECRET_ACCESS_KEY\n\ndb=postgres://ada:YOUR_PASSWORD@db.example.com:5432/app\n",
          );
        });
        And("carrying it again shall change nothing", async () => expect((await bundleCards(harvest(), root())).changed).toBe(false));
      });
      RuleScenario("What Studio carries now", ({ When, Then }) => {
        let found: string[];
        When("the writing inside Studio is put through the same check", () => {
          found = readdirSync(CARRIED_CONTENT).filter((name) => {
            const text = readFileSync(join(CARRIED_CONTENT, name), "utf8");
            return withoutCredentials(text) !== text;
          });
        });
        Then("nothing in it shall need a placeholder", () => expect(found).toEqual([]));
      });
    },
  );
});
