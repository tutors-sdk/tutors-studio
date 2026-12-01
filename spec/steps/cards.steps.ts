import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { applyPlan } from "../../src/application/use-cases/apply-plan.ts";
import type { AuthoringPort, OpenedPage, PageEntry, PagePlan } from "../../src/application/ports/authoring.ts";
import { noteFromRest } from "../../src/domain/card-page.ts";

const feature = await loadFeature("spec/features/cards.feature");

const ICON = "---\nicon:\n  type: fluent-color:code-24\n---\n\n";
const REST = "## Reading\n\n- Chapter 4 of the book\n\n## Before the lab\n\nInstall the JDK.";
const WEEK_3 = `${ICON}# Week 3: Loops\n\nThis week we look at for and while loops.\n\n${REST}\n`;
const unescaped = (text: string) => text.replaceAll("\\n", "\n");

describeFeature(feature, ({ Rule }) => {
  let fs: MemoryFileSystem;
  let authoring: AuthoringPort;
  let opened: OpenedPage;
  let planned: PagePlan;
  let listed: PageEntry[];

  const course = (more: Record<string, string>) => {
    fs = new MemoryFileSystem({
      "course.md": "# Java for Dummies\n\nA first course in Java.\n",
      "unit-1/unit.md": "# Weeks 1–4\n",
      "unit-1/topic-01/topic.md": `${ICON}# Week 1\n\nThis week's lectures, labs and readings.\n`,
      "unit-1/topic-01/talk-01/talk.md": "# Hello Java\n\nThe first lecture.\n",
      ...more,
    });
    authoring = createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => "plan-1" });
  };
  const week3 = () => course({ "unit-1/topic-03/topic.md": WEEK_3, "unit-1/topic-03/note-01/note.md": "# Loops cheat sheet\n\nfor, while, do.\n" });
  const read = async (path: string) => new TextDecoder().decode(await fs.read(path));
  const opens = async (_: unknown, path: string) => void (opened = await authoring.openPage(path));
  const accepts = async () => {
    if (!planned.ok) throw new Error(planned.message);
    await applyPlan(fs, planned.plan);
  };
  const lists = async (_: unknown, folder: string) => void (listed = await authoring.pages(folder));
  const savesMoving = async () => void (planned = await authoring.planCard(opened, opened.card!.title, opened.card!.summary, true));

  Rule(
    "When a lecturer opens a page Tutors reads only as a card, the Studio shall show it as the card's title and the line under the title, not as a page to write.",
    ({ RuleScenario }) => {
      RuleScenario("A week's topic.md opens as its card", ({ Given, When, Then, And }) => {
        Given(`a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing`, week3);
        When("the lecturer opens {string} to write", opens);
        Then("Studio shall open it as the week's card titled {string} with the line {string}", (_, title: string, summary: string) => {
          expect(opened.card).toMatchObject({ kind: "topic", title, summary });
        });
        And("the card's other writing shall start with {string}", (_, start: string) => expect(opened.card?.rest.startsWith(start)).toBe(true));
      });
      RuleScenario("A note opens as a page", ({ Given, When, Then }) => {
        Given(`a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing`, week3);
        When("the lecturer opens {string} to write", opens);
        Then("Studio shall open it as a page to write", () => expect(opened.card).toBeUndefined());
      });
      RuleScenario("The course's own page opens as a page", ({ Given, When, Then }) => {
        Given(`a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing`, week3);
        When("the lecturer opens {string} to write", opens);
        Then("Studio shall open it as a page to write", () => expect(opened.card).toBeUndefined());
      });
    },
  );

  Rule(
    "When the lecturer saves a card, the Studio shall plan the title as the file's first line and the line under the title as the line after it, keeping the settings at the file's top.",
    ({ RuleScenario }) => {
      RuleScenario("A new title and summary for a week", ({ Given, When, And, Then }) => {
        Given(`a course whose week "unit-1/topic-01" has a topic.md with a title and a summary`, () => course({}));
        When("the lecturer saves the card of {string} as {string} with the line {string}", async (_, path: string, title: string, summary: string) => {
          opened = await authoring.openPage(path);
          planned = await authoring.planCard(opened, title, summary, true);
        });
        And("accepts the plan", accepts);
        Then("{string} shall be the icon settings, then {string}, a blank line and {string}", async (_, path: string, title: string, summary: string) => {
          expect(await read(path)).toBe(`${ICON}${title}\n\n${summary}\n`);
        });
      });
    },
  );

  Rule(
    "When a week's, unit's or side's card holds writing after the line under its title, the Studio shall offer to move that writing into a new note beside the card, in the same plan that saves the card.",
    ({ RuleScenario }) => {
      RuleScenario("The week's writing moves into a note", ({ Given, When, And, Then }) => {
        Given(`a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing`, week3);
        When("the lecturer opens {string} to write", opens);
        And("saves the card as it is, moving the rest of its writing", savesMoving);
        Then("the plan shall say it moves the writing into {string}", (_, note: string) => {
          expect(planned.ok && planned.plan.summary).toContain(note);
          expect(planned.ok && planned.plan.ops.map((op) => (op.op === "move" ? op.to : op.path))).toEqual(["unit-1/topic-03/topic.md", note]);
        });
        When("the lecturer accepts the plan", accepts);
        Then("{string} shall hold only the icon settings, the title and the line under it", async (_, path: string) => {
          expect(await read(path)).toBe(`${ICON}# Week 3: Loops\n\nThis week we look at for and while loops.\n`);
        });
        And("{string} shall hold the writing that was below the line", async (_, path: string) => {
          expect(await read(path)).toBe("# Reading\n\n- Chapter 4 of the book\n\n## Before the lab\n\nInstall the JDK.\n");
        });
      });
      RuleScenario("A talk's card has no note to move into", ({ Given, When, And, Then }) => {
        Given(`a course whose talk "unit-1/topic-01/talk-01" has a talk.md with more writing`, () =>
          course({ "unit-1/topic-01/talk-01/talk.md": "# Hello Java\n\nThe first lecture.\n\nSpeaker notes for me.\n" }),
        );
        When("the lecturer opens {string} to write", opens);
        And("saves the card as it is, moving the rest of its writing", savesMoving);
        Then("Studio shall say {string}", (_, words: string) => expect(planned).toEqual({ ok: false, message: words }));
      });
    },
  );

  Rule("If the lecturer saves a card without moving its other writing, then the Studio shall keep that writing in the file as it was.", ({ RuleScenario }) => {
    RuleScenario("A new title keeps the writing below", ({ Given, When, And, Then }) => {
      Given(`a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing`, week3);
      When("the lecturer opens {string} to write", opens);
      And("saves the card titled {string} without moving the rest of its writing", async (_, title: string) => {
        planned = await authoring.planCard(opened, title, opened.card!.summary, false);
      });
      And("accepts the plan", accepts);
      Then("{string} shall start with the icon settings and {string}", async (_, path: string, title: string) => {
        expect((await read(path)).startsWith(`${ICON}${title}\n`)).toBe(true);
      });
      And("{string} shall still hold the writing that was below the line", async (_, path: string) => expect(await read(path)).toContain(`\n${REST}\n`));
      And("no note shall have been added to {string}", async (_, folder: string) => {
        expect((await fs.list(folder)).map((entry) => entry.name).sort()).toEqual(["note-01", "topic.md"]);
      });
    });
  });

  Rule("The Studio shall list a page Tutors reads only as a card as the folder's Card, with Edit the card in place of Write.", ({ RuleScenario }) => {
    RuleScenario("A week's pages", ({ Given, When, Then }) => {
      Given(`a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing`, week3);
      When("the lecturer lists the pages of {string}", lists);
      Then("{string} shall be listed as a card", (_, path: string) => expect(listed.find((page) => page.path === path)?.card).toBe(true));
    });
    RuleScenario("A note's page", ({ Given, When, Then }) => {
      Given(`a course whose week "unit-1/topic-03" has a topic.md with a title, a summary and more writing`, week3);
      When("the lecturer lists the pages of {string}", lists);
      Then("{string} shall be listed as a page", (_, path: string) => expect(listed.find((page) => page.path === path)?.card).toBeUndefined());
    });
  });

  Rule(
    "When writing moves from a card into a note, the Studio shall title the note with the writing's first heading, or with the card's title when the writing starts with no heading, and point its relative links one folder up.",
    ({ RuleScenario }) => {
      const note = (_: unknown, rest: string, card: string, expected: string) => expect(noteFromRest(card, unescaped(rest))).toBe(unescaped(expected));
      RuleScenario("Writing that starts with a heading", ({ Then }) => {
        Then("the note made from {string} under the card {string} shall be {string}", note);
      });
      RuleScenario("Writing with no heading", ({ Then }) => {
        Then("the note made from {string} under the card {string} shall be {string}", note);
      });
    },
  );
});
