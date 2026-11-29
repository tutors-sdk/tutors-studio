// @vitest-environment jsdom
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { EditorState } from "@codemirror/state";
import { history, undo } from "@codemirror/commands";
import type { Editor } from "@tiptap/core";
import { anthropicAssistant } from "../../src/adapters/assistant/anthropic/anthropic-assistant.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { MemorySecrets } from "../../src/adapters/secrets/memory/memory-secrets.ts";
import { MemorySettings } from "../../src/adapters/settings/memory/memory-settings.ts";
import { createCompanion, type CompanionPort } from "../../src/application/companion/companion.ts";
import type { AskContext } from "../../src/application/ports/assistant.ts";
import { chosenAssistant } from "../../src/application/use-cases/assistant.ts";
import { createPreferences } from "../../src/application/use-cases/preferences.ts";
import { trailTo, type MapNode } from "../../src/domain/course-map.ts";
import { writeIntoEditor, type EditorOnScreen } from "../../src/ui/page-on-screen.ts";
import { pageOf, plainEditor, putPlain, readPlain } from "../../src/ui/plain-writing.ts";
import { readSource, sourceChange, type ReadRange } from "../../src/ui/source-writing.ts";
import { FakeClaude } from "../../tests/support/fake-claude.ts";

// jsdom lays nothing out; ProseMirror asks where the cursor is to scroll it into view.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

const feature = await loadFeature("spec/features/assistant-on-screen.feature");
const COURSE = "/home/lecturer/web-dev";
const PAGE = "topic-02/talk-01/talk.md";
const SOURCE = "# Flexbox\n";
/** Gherkin strings carry line breaks as \n. */
const lines = (text: string) => text.replace(/\\n/g, "\n");

const node = (path: string, title: string, children: MapNode[] = []): MapNode =>
  ({ path, name: path.split("/").pop() ?? "", title, kind: null, label: null, unpublished: false, excluded: false, status: "ok", findings: [], children }) as unknown as MapNode;
const MAP = node("", "Web Development 2", [
  node("topic-01", "Week 1"),
  node("topic-02", "Week 2: Layout", [node("topic-02/unit-1", "Grids", [node("topic-02/unit-1/talk-01", "Flexbox")])]),
]);

describeFeature(feature, ({ Rule }) => {
  let claude: FakeClaude | null = null;
  let companion: CompanionPort;
  let fs: MemoryFileSystem;
  let context: AskContext;
  /** The page as the lecturer has it in an editor, and the editor as the helper reaches it. */
  let onScreen: EditorOnScreen | null = null;
  let plain: Editor | undefined;
  let source: EditorState | undefined;
  let opened = "";
  let said = "";
  let editorSaid = "";

  let allowed = true;
  /** Claude chosen in Settings with the lecturer's key, answering `answer`, allowed to read the course or not. */
  const bind = async (answer: string) => {
    const fake = new FakeClaude(answer);
    claude = fake;
    const preferences = createPreferences({ settings: new MemorySettings({ remoteOptIn: allowed ? [COURSE] : [] }), secrets: new MemorySecrets() });
    await preferences.setAssistant("anthropic", "claude-opus-5-5");
    await preferences.setAssistantKey("sk-ant-good");
    companion = createCompanion({
      assistant: chosenAssistant({ preferences, course: COURSE, providers: { anthropic: (options) => anthropicAssistant({ ...options, fetch: fake.fetch }) } }),
    });
  };
  const claudeChosen = (may: boolean) => async () => {
    fs = new MemoryFileSystem({ "course.md": "# Web\n", [PAGE]: SOURCE });
    allowed = may;
    context = { where: "Writing a page", problems: [] };
    onScreen = null;
    await bind("It needs a new name so Tutors can see it.");
  };
  const noneChosen = () => {
    fs = new MemoryFileSystem({ "course.md": "# Web\n", [PAGE]: SOURCE });
    claude = null;
    companion = createCompanion({ assistant: noAssistant });
    context = { where: "Writing a page", problems: [] };
    onScreen = null;
  };
  /** The next answer Claude gives, the course and its permission as they were. */
  const claudeWrites = (_: unknown, answer: string) => bind(lines(answer));

  /** The plain editor with the lecturer's skeleton, handed to the helper as PlainEditor.svelte does. */
  const inPlain = (_: unknown, skeleton: string) => {
    opened = lines(skeleton);
    source = undefined;
    // Mounted, as in the window: TipTap keeps its Undo history only for an editor on a page.
    const host = document.createElement("div");
    document.body.append(host);
    plain = plainEditor(opened, host);
    const editor = plain;
    let range: { from: number; to: number } | undefined;
    onScreen = {
      read: () => {
        const found = readPlain(editor);
        range = found.range;
        return { text: found.text, selected: found.selected };
      },
      put: (words, into, shown) => {
        putPlain(editor, words, into, range);
        editorSaid = shown;
      },
    };
  };
  /** The markdown editor with the page, handed to the helper as PageEditor.svelte does. */
  const inSource = (_: unknown, page: string) => {
    opened = lines(page);
    plain = undefined;
    source = EditorState.create({ doc: opened, extensions: [history()] });
    let range: ReadRange | undefined;
    onScreen = {
      read: () => {
        const found = readSource(source!);
        range = found.range;
        return { text: found.text, selected: found.selected };
      },
      put: (words, into, shown) => {
        source = source!.update(sourceChange(source!, words, into, range)).state;
        editorSaid = shown;
      },
    };
  };
  const selects = (_: unknown, words: string) => {
    if (source) {
      const at = source.doc.toString().indexOf(words);
      source = source.update({ selection: { anchor: at, head: at + words.length } }).state;
      return;
    }
    let from = -1;
    plain!.state.doc.descendants((child, position) => {
      if (from === -1 && child.isText && child.text?.includes(words)) from = position + child.text.indexOf(words);
    });
    plain!.commands.setTextSelection({ from, to: from + words.length });
  };

  const asks = async (_: unknown, question: string) => {
    const page = onScreen ? { title: "Flexbox", ...onScreen.read() } : undefined;
    await companion.ask(question, { ...context, ...(page ? { page } : {}) });
  };
  const writes = async (_: unknown, request: string) => {
    said = (await writeIntoEditor(onScreen, companion, request, { ...context, title: "Flexbox", by: "Claude" })).text;
  };
  const sent = (_: unknown, words: string) => expect(claude!.sent()).toContain(JSON.stringify(words).slice(1, -1));
  const notSent = (_: unknown, words: string) => expect(claude!.sent()).not.toContain(words);
  const told = (_: unknown, words: string) => expect(claude!.requests[0].body.system?.[0].text).toContain(words);
  const plainHolds = (_: unknown, words: string) => expect(pageOf(plain!)).toContain(lines(words));
  const sourceHolds = (_: unknown, page: string) => expect(source!.doc.toString()).toBe(lines(page));
  const unchanged = async () => expect(new TextDecoder().decode(await fs.read(PAGE))).toBe(SOURCE);
  const companionSays = (_: unknown, sentence: string) => expect(said).toBe(sentence);

  Rule(
    "When the lecturer asks the companion a question in an open course, the Studio shall send the assistant the course's title and the week and item on screen with it.",
    ({ RuleScenario }) => {
      RuleScenario("Asking from a talk in week 2", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", claudeChosen(true));
        And("the lecturer is on {string} in {string} of {string}", (_, item: string, week: string, title: string) => {
          context = { where: item, problems: [], course: title, trail: [week, item] };
        });
        When("the lecturer asks {string}", asks);
        Then("Claude shall have been sent {string}", sent);
        And("Claude shall have been sent {string}", sent);
      });
      RuleScenario("The trail from the course map", ({ Then, And }) => {
        Then("the trail to {string} shall be {string}, {string}, {string}", (_, path: string, ...titles: string[]) => expect(trailTo(MAP, path)).toEqual(titles));
        And("the trail to the course home shall be empty", () => expect(trailTo(MAP, "")).toEqual([]));
      });
    },
  );

  Rule("While a page is open in an editor, the companion shall send the assistant that page's words as they stand, unsaved words included.", ({ RuleScenario }) => {
    RuleScenario("A skeleton not yet saved", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", claudeChosen(true));
      And("the lecturer has a page open with {string} typed but not saved", inSource);
      When("the lecturer asks {string}", asks);
      Then("Claude shall have been sent {string}", sent);
      And("Claude shall have been sent {string}", sent);
    });
    RuleScenario("No page open, no page sent", ({ Given, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", claudeChosen(true));
      When("the lecturer asks {string}", asks);
      Then("Claude shall not have been sent {string}", notSent);
    });
  });

  Rule(
    "When the lecturer asks the companion to write into the page open in an editor, the Studio shall put the assistant's words into the editor as one change that Undo takes back, and write nothing to the course.",
    ({ RuleScenario }) => {
      RuleScenario("A skeleton filled in, in the plain editor", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", claudeChosen(true));
        And("Claude will write {string}", claudeWrites);
        And("the lecturer has the skeleton {string} open in the plain editor", inPlain);
        When("the lecturer asks the companion to write {string}", writes);
        Then("the plain editor shall hold {string}", plainHolds);
        And("one Undo shall bring back the skeleton", () => {
          plain!.commands.undo();
          expect(pageOf(plain!).trim()).toBe(opened.trim());
        });
        And("the course shall be unchanged", unchanged);
      });
      RuleScenario("A skeleton filled in, in the markdown editor, its settings kept", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", claudeChosen(true));
        And("Claude will write {string}", claudeWrites);
        And("the lecturer has the page {string} open in the markdown editor", inSource);
        When("the lecturer asks the companion to write {string}", writes);
        Then("the markdown editor shall hold {string}", sourceHolds);
        And("one Undo shall bring back the page", () => {
          undo({ state: source!, dispatch: (transaction) => void (source = transaction.state) });
          expect(source!.doc.toString()).toBe(opened);
        });
        And("the course shall be unchanged", unchanged);
      });
    },
  );

  Rule("When the lecturer has words selected as they ask the companion to write, the Studio shall put the assistant's words in place of those words only.", ({ RuleScenario }) => {
    RuleScenario("One paragraph rewritten in the markdown editor", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", claudeChosen(true));
      And("Claude will write {string}", claudeWrites);
      And("the lecturer has the page {string} open in the markdown editor", inSource);
      And("the lecturer has selected {string}", selects);
      When("the lecturer asks the companion to write {string}", writes);
      Then("Claude shall have been sent {string}", sent);
      And("the markdown editor shall hold {string}", sourceHolds);
    });
    RuleScenario("One paragraph rewritten in the plain editor", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", claudeChosen(true));
      And("Claude will write {string}", claudeWrites);
      And("the lecturer has the skeleton {string} open in the plain editor", inPlain);
      And("the lecturer has selected {string}", selects);
      When("the lecturer asks the companion to write {string}", writes);
      Then("the plain editor shall hold {string}", plainHolds);
      And("the plain editor shall hold {string}", plainHolds);
      And("the plain editor shall not hold {string}", (_, words: string) => expect(pageOf(plain!)).not.toContain(words));
    });
  });

  Rule("If the assistant cannot write or gives nothing to write, then the Studio shall leave the page as it was and say why.", ({ RuleScenario }) => {
    RuleScenario("Not allowed to read this course", ({ Given, And, When, Then }) => {
      Given("Claude is chosen but not allowed to read the course", claudeChosen(false));
      And("the lecturer has the skeleton {string} open in the plain editor", inPlain);
      When("the lecturer asks the companion to write {string}", writes);
      Then("the companion shall say {string}", companionSays);
      And("the plain editor shall hold {string}", plainHolds);
      And("Claude shall have been sent nothing", () => expect(claude!.requests).toHaveLength(0));
    });
    RuleScenario("An empty answer", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", claudeChosen(true));
      And("Claude will write {string}", claudeWrites);
      And("the lecturer has the skeleton {string} open in the plain editor", inPlain);
      When("the lecturer asks the companion to write {string}", writes);
      Then("the companion shall say {string}", companionSays);
    });
  });

  Rule("While no assistant is chosen, the companion shall offer no writing into a page and say where to choose one.", ({ RuleScenario }) => {
    RuleScenario("No assistant", ({ Given, And, When, Then }) => {
      Given("no assistant is chosen", noneChosen);
      And("the lecturer has the skeleton {string} open in the plain editor", inPlain);
      When("the lecturer asks the companion to write {string}", writes);
      Then("the companion shall say {string}", companionSays);
      And("the plain editor shall hold {string}", plainHolds);
    });
  });

  Rule("If the assistant's page leaves out a heading the lecturer wrote, then the Studio shall name that heading beside Undo.", ({ RuleScenario }) => {
    RuleScenario("A heading dropped", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", claudeChosen(true));
      And("Claude will write {string}", claudeWrites);
      And("the lecturer has the skeleton {string} open in the plain editor", inPlain);
      When("the lecturer asks the companion to write {string}", writes);
      Then("the editor shall say {string}", (_, sentence: string) => expect(editorSaid).toBe(sentence));
    });
  });

  Rule("The Studio shall tell the assistant to keep the lecturer's headings, sentences, code and links when it writes a whole page.", ({ RuleScenario }) => {
    RuleScenario("What every assistant is told", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", claudeChosen(true));
      And("Claude will write {string}", claudeWrites);
      And("the lecturer has the skeleton {string} open in the plain editor", inPlain);
      When("the lecturer asks the companion to write {string}", writes);
      Then("Claude shall have been told {string}", told);
      And("Claude shall have been told {string}", told);
      And("Claude shall have been sent {string}", sent);
    });
  });
});
