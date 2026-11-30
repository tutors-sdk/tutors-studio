import { readFileSync } from "node:fs";
import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { EditorState } from "@codemirror/state";
import { history, undo } from "@codemirror/commands";
import { anthropicAssistant } from "../../src/adapters/assistant/anthropic/anthropic-assistant.ts";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { MemorySecrets } from "../../src/adapters/secrets/memory/memory-secrets.ts";
import { MemorySettings } from "../../src/adapters/settings/memory/memory-settings.ts";
import { createCompanion, type CompanionPort } from "../../src/application/companion/companion.ts";
import type { OpenPage, QueuedTask } from "../../src/application/companion/work-queue.ts";
import { chosenAssistant } from "../../src/application/use-cases/assistant.ts";
import { AssistantLane, oneAtATime } from "../../src/application/assistant-lane.ts";
import type { AssistantPort } from "../../src/application/ports/assistant.ts";
import { createPreferences } from "../../src/application/use-cases/preferences.ts";
import type { MapNode } from "../../src/domain/course-map.ts";
import { panelLists, placeLine, queueCount, stateLine, type TaskState } from "../../src/domain/work-queue.ts";
import { HelperOnScreen, type WindowNow } from "../../src/ui/helper-on-screen.svelte.ts";
import { readSource, sourceChange, type ReadRange } from "../../src/ui/source-writing.ts";
import { FakeClaude } from "../../tests/support/fake-claude.ts";

const feature = await loadFeature("spec/features/helper-queue.feature");
const COURSE = "/home/lecturer/web-dev";
const PAGE = "topic-02/talk-01/talk.md";
const SAVED = "# Flexbox\n";
/** Gherkin strings carry line breaks as \n. */
const lines = (text: string) => text.replace(/\\n/g, "\n");

const node = (path: string, title: string, children: MapNode[] = []): MapNode =>
  ({ path, name: path.split("/").pop() ?? "", title, kind: null, label: null, unpublished: false, excluded: false, status: "ok", findings: [], children }) as unknown as MapNode;
const TALK = node("topic-02/talk-01", "Flexbox");
const WEEK_3 = node("topic-03", "Week 3: Forms", [node("topic-03/talk-01", "Labels")]);
const MAP = node("", "Web Development 2", [node("topic-02", "Week 2: Layout", [TALK]), WEEK_3]);
const nodeFor = (page: string) => (page.startsWith("topic-02/") ? TALK : WEEK_3.children[0]);

/** Pauses until promises already resolved have run their callbacks, the queue's included. */
const settle = async (rounds = 20) => {
  for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

describeFeature(feature, ({ Rule }) => {
  let fs: MemoryFileSystem;
  let companion: CompanionPort;
  /** What Studio sent Claude, as each request left, and the requests Claude is holding until it answers. */
  let asked: string[] = [];
  let held: { answer: (text?: string) => void }[] = [];
  let slow = false;
  let answer = "An answer.";
  let win: WindowNow;
  let helper: HelperOnScreen;
  /** The markdown editor on screen, as PageEditor.svelte hands it up, and the page it opened with. */
  let source: EditorState | undefined;
  let opened = "";
  let routes: string[] = [];

  const claude = async (allowed: boolean) => {
    fs = new MemoryFileSystem({ "course.md": "# Web\n", [PAGE]: SAVED });
    asked = [];
    held = [];
    slow = false;
    answer = "An answer.";
    routes = [];
    const fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push(String(init?.body));
      if (!slow) return new FakeClaude(answer).fetch(input, init);
      return new Promise<Response>((resolve) => held.push({ answer: (text = answer) => resolve(new FakeClaude(text).fetch(input, init)) }));
    };
    const preferences = createPreferences({ settings: new MemorySettings({ remoteOptIn: allowed ? [COURSE] : [] }), secrets: new MemorySecrets() });
    await preferences.setAssistant("anthropic", "claude-opus-5-5");
    await preferences.setAssistantKey("sk-ant-good");
    companion = createCompanion({ assistant: chosenAssistant({ preferences, course: COURSE, providers: { anthropic: (options) => anthropicAssistant({ ...options, fetch }) } }) });
    start();
  };
  /** The window as App.svelte describes it to the helper, on week 2's talk with nothing open over it. */
  const start = () => {
    source = undefined;
    win = {
      pane: null,
      node: TALK,
      view: { map: MAP, findings: [] },
      course: { key: COURSE, name: "web-dev", companion },
      page: null,
      fileNames: false,
      guide: companion,
      chosen: { provider: "anthropic" },
    };
    helper = new HelperOnScreen(() => win, {
      openCourse: async (key) => {
        routes.push(`course ${key}`);
        win.course = { key, name: "web-dev", companion };
        return true;
      },
      select: (path) => void routes.push(`show ${path}`),
      openPage: async (path, editor) => void routes.push(`page ${path} ${editor}`),
    });
  };
  /** The markdown editor holding `page`, handed to the helper as PageEditor.svelte does. */
  const inSource = (path: string, page: string) => {
    opened = page;
    source = EditorState.create({ doc: page, extensions: [history()] });
    win = { ...win, pane: "editing", node: nodeFor(path), page: { path } };
    const editor: OpenPage = {
      read: () => {
        const found = readSource(source!);
        return { text: found.text, selected: found.selected, at: found.range };
      },
      put: (words, into, _said, at) => void (source = source!.update(sourceChange(source!, words, into, at as ReadRange | undefined)).state),
    };
    helper.hold(editor);
  };
  const task = (request: string): QueuedTask => {
    const found = helper.tasks.find((each) => each.request === request);
    expect(found, `no task "${request}"`).toBeDefined();
    return found!;
  };
  /** Claude answers whatever it holds, and the queue works through to its end. */
  const finished = async () => {
    for (let i = 0; i < 50 && (held.length > 0 || helper.tasks.some((each) => each.state === "waiting" || each.state === "working")); i++) {
      held.shift()?.answer();
      await settle(2);
    }
    await settle();
  };

  const allowed = () => claude(true);
  const takesItsTime = () => void (slow = true);
  /** Claude's next writing, held until the queue is let finish, so the lecturer can go elsewhere first. */
  const willWrite = (_: unknown, words: string) => {
    answer = lines(words);
    slow = true;
  };
  const skeleton = (_: unknown, page: string) => inSource(PAGE, lines(page));
  const selects = (_: unknown, words: string) => {
    const at = source!.doc.toString().indexOf(words);
    source = source!.update({ selection: { anchor: at, head: at + words.length } }).state;
  };
  const asks = async (_: unknown, question: string) => {
    helper.ask(question);
    await settle();
  };
  const writes = async (_: unknown, request: string) => {
    helper.write(request);
    await settle();
  };
  const goesElsewhere = (_: unknown, title: string) => {
    helper.hold(null);
    win = { ...win, pane: null, page: null, node: title === WEEK_3.title ? WEEK_3 : TALK };
  };
  const answers = async () => {
    held.shift()?.answer();
    await settle();
  };
  /** The page opened again in the markdown editor: week 2's talk as the lecturer left it, or week 3's. */
  const answersAll = async () => {
    while (held.length > 0 || helper.tasks.some((each) => each.state === "waiting" || each.state === "working")) await answers();
  };
  const reopens = (_: unknown, path: string) => {
    const left = opened;
    inSource(path, path === PAGE ? left : "# Labels");
    opened = left;
  };
  const editorHolds = (_: unknown, page: string) => expect(source!.doc.toString()).toBe(lines(page));
  const undoes = (page: string) => () => {
    undo({ state: source!, dispatch: (transaction) => void (source = transaction.state) });
    expect(source!.doc.toString()).toBe(lines(page));
  };
  const taskSays = (_: unknown, sentence: string) => expect(helper.tasks[0].said).toBe(sentence);
  const unchanged = async () => expect(new TextDecoder().decode(await fs.read(PAGE))).toBe(SAVED);
  const holds = (_: unknown, first: string, firstState: TaskState, second: string, secondState: TaskState) => {
    expect(task(first).state).toBe(firstState);
    expect(task(second).state).toBe(secondState);
  };
  const askedTimes = (_: unknown, times: number) => expect(asked).toHaveLength(times);

  Rule(
    "When the lecturer asks the helper for work while earlier work is unfinished, the Studio shall add it to the end of the helper's queue and leave the lecturer free to go to another screen.",
    ({ RuleScenario }) => {
      RuleScenario("Asking twice without waiting", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        And("Claude takes its time", takesItsTime);
        And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
        When("the lecturer asks the helper to write {string}", writes);
        And("the lecturer closes the editor and goes to {string}", goesElsewhere);
        And("the lecturer asks the helper {string}", asks);
        Then("the queue shall hold {string} working and {string} waiting", (_, first: string, second: string) => holds(_, first, "working", second, "waiting"));
      });
    },
  );

  Rule("The Studio shall do the helper's queued work one task at a time, in the order it was asked.", ({ RuleScenario }) => {
    RuleScenario("Three questions, in order", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", allowed);
      And("Claude takes its time", takesItsTime);
      When("the lecturer asks the helper {string}, {string} and {string} one after another", async (_: unknown, ...questions: string[]) => {
        for (const question of questions) await asks(_, question);
      });
      Then("Claude shall have been asked {int} time", askedTimes);
      When("Claude answers", answers);
      Then("Claude shall have been asked {int} times", askedTimes);
      When("Claude answers the rest", answersAll);
      Then("Claude shall have been asked {string}, {string} and {string} in that order", (_: unknown, ...questions: string[]) => {
        expect(asked).toHaveLength(3);
        questions.forEach((question, index) => expect(asked[index]).toContain(question));
        expect(helper.tasks.map((each) => each.state)).toEqual(["done", "done", "done"]);
      });
    });
  });

  Rule(
    "The Studio shall do each queued task with the screen, course, week, item and page as they stood when the lecturer asked, wherever the lecturer is when it runs.",
    ({ RuleScenario }) => {
      RuleScenario("Writing asked in week 2 runs while the lecturer is in week 3", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        And("Claude takes its time", takesItsTime);
        And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
        When("the lecturer asks the helper {string}", asks);
        And("the lecturer asks the helper to write {string}", writes);
        And("the lecturer closes the editor and goes to {string}", goesElsewhere);
        And("Claude answers the rest", answersAll);
        Then("the second request to Claude shall carry {string} and {string}", (_: unknown, ...words: string[]) =>
          words.forEach((each) => expect(asked[1]).toContain(JSON.stringify(lines(each)).slice(1, -1))),
        );
        And("the second request to Claude shall not carry {string}", (_, words: string) => expect(asked[1]).not.toContain(words));
      });
    },
  );

  Rule(
    "While the helper's queue holds work, the helper shall show how many tasks are working, waiting, ready or finished, and list each with where it was asked and how it stands.",
    ({ RuleScenario }) => {
      RuleScenario("How the queue reads", ({ Then, And }) => {
        Then("a queue of {int} working, {int} waiting and {int} ready shall read {string}", (_, working: number, waiting: number, ready: number, words: string) => {
          const states: TaskState[] = [...Array(working).fill("working"), ...Array(waiting).fill("waiting"), ...Array(ready).fill("ready"), "done"];
          expect(queueCount(states)).toBe(words);
        });
        And("a queue with {int} finished and unread shall read {string}", (_, fresh: number, words: string) => expect(queueCount(["done", "done", "failed"], fresh)).toBe(words));
        And("a task asked writing {string} in {string} of {string} shall read {string}", (_, page: string, week: string, course: string, words: string) =>
          expect(
            placeLine({ courseKey: COURSE, course, path: "topic-02/talk-01", where: "Writing a page", trail: [week], page: { path: PAGE, title: page, editor: "writing" } }),
          ).toBe(words),
        );
        And("a task asked on {string} in {string} shall read {string}", (_, where: string, course: string, words: string) =>
          expect(placeLine({ courseKey: COURSE, course, path: "", where, trail: [], page: null })).toBe(words),
        );
        And("a waiting task with {int} ahead of it shall read {string}", (_, ahead: number, words: string) => expect(stateLine("waiting", ahead)).toBe(words));
      });
    },
  );

  Rule("When writing for a page finishes while that page is open in an editor, the Studio shall put it into the editor as one change that Undo takes back.", ({ RuleScenario }) => {
    RuleScenario("The lecturer stays on the page", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", allowed);
      And("Claude will write {string}", willWrite);
      And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
      When("the lecturer asks the helper to write {string}", writes);
      And("the queue has finished", finished);
      Then("the markdown editor shall hold {string}", editorHolds);
      And("one Undo shall bring back the skeleton", () => undoes(opened)());
      And("the task shall say {string}", taskSays);
    });
  });

  Rule(
    "When writing for a page finishes while that page is not open, the Studio shall keep it ready and put it into the editor when the lecturer next opens that page, writing nothing to the course.",
    ({ RuleScenario }) => {
      RuleScenario("Back to the page later", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        And("Claude will write {string}", willWrite);
        And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
        When("the lecturer asks the helper to write {string}", writes);
        And("the lecturer closes the editor and goes to {string}", goesElsewhere);
        And("the queue has finished", finished);
        Then("the task shall be ready to put in", () => expect(helper.tasks[0].state).toBe("ready"));
        And("the course shall be unchanged", unchanged);
        When("the lecturer opens the page {string} again", reopens);
        Then("the markdown editor shall hold {string}", editorHolds);
        And("one Undo shall bring back the skeleton", () => undoes(opened)());
        And("the course shall still be unchanged", unchanged);
      });
      RuleScenario("Another page opens first", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        And("Claude will write {string}", willWrite);
        And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
        When("the lecturer asks the helper to write {string}", writes);
        And("the lecturer closes the editor and goes to {string}", goesElsewhere);
        And("the queue has finished", finished);
        And("the lecturer opens the page {string} again", reopens);
        Then("the markdown editor shall hold {string}", editorHolds);
        And("the task shall be ready to put in", () => expect(helper.tasks[0].state).toBe("ready"));
      });
    },
  );

  Rule("When the lecturer chooses Go there on a queued task, the Studio shall open the course, week or item and page it was asked from.", ({ RuleScenario }) => {
    RuleScenario("Go there from another course", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", allowed);
      And("Claude takes its time", takesItsTime);
      And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
      When("the lecturer asks the helper to write {string}", writes);
      And("the lecturer opens another course", () => {
        helper.hold(null);
        win = { ...win, pane: null, page: null, node: null, view: null, course: { key: "/home/lecturer/mobile", name: "mobile", companion } };
      });
      And("the lecturer chooses Go there on the task", () => helper.goTo(helper.tasks[0].place));
      Then("Studio shall have opened the course {string}", (_, key: string) => expect(routes[0]).toBe(`course ${key}`));
      And("Studio shall have shown {string}", (_, path: string) => expect(routes[1]).toBe(`show ${path}`));
      And("Studio shall have opened {string} in the markdown editor", (_, path: string) => expect(routes[2]).toBe(`page ${path} editing`));
    });
  });

  Rule(
    "If the words selected when the lecturer asked are no longer in the page once, then the Studio shall leave the page as it is, say why, and offer the writing to copy.",
    ({ RuleScenario }) => {
      RuleScenario("The selected paragraph was rewritten meanwhile", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        And("Claude will write {string}", willWrite);
        And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
        And("the lecturer has selected {string}", selects);
        When("the lecturer asks the helper to write {string}", writes);
        And("the lecturer closes the editor and goes to {string}", goesElsewhere);
        And("the queue has finished", finished);
        And("the lecturer opens the page again, now reading {string}", (_, page: string) => inSource(PAGE, lines(page)));
        Then("the markdown editor shall hold {string}", editorHolds);
        And("the task shall say {string}", taskSays);
        And("the task shall keep {string} to copy", (_, words: string) => {
          expect(helper.tasks[0].state).toBe("failed");
          expect(helper.tasks[0].markdown).toBe(words);
        });
      });
      RuleScenario("The selected paragraph is still there", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        And("Claude will write {string}", willWrite);
        And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
        And("the lecturer has selected {string}", selects);
        When("the lecturer asks the helper to write {string}", writes);
        And("the lecturer closes the editor and goes to {string}", goesElsewhere);
        And("the queue has finished", finished);
        And("the lecturer opens the page {string} again", reopens);
        Then("the markdown editor shall hold {string}", editorHolds);
      });
    },
  );

  Rule("If the lecturer changed the page after asking for the whole page to be written, then the Studio shall say so beside Undo.", ({ RuleScenario }) => {
    RuleScenario("The lecturer kept typing while Claude wrote", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", allowed);
      And("Claude takes its time", takesItsTime);
      And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
      When("the lecturer asks the helper to write {string}", writes);
      And("the lecturer types {string} at the end", (_, words: string) => {
        source = source!.update({ changes: { from: source!.doc.length, insert: lines(words) } }).state;
      });
      And("Claude answers {string}", async (_, words: string) => {
        held.shift()?.answer(lines(words));
        await finished();
      });
      Then("the markdown editor shall hold {string}", editorHolds);
      And("the task shall say {string}", taskSays);
      And("one Undo shall bring back {string}", (_, page: string) => undoes(page)());
    });
  });

  Rule("When the lecturer takes a waiting task out of the queue, the Studio shall not do it.", ({ RuleScenario }) => {
    RuleScenario("Changed my mind", ({ Given, And, When, Then }) => {
      Given("Claude is chosen and allowed to read the course", allowed);
      And("Claude takes its time", takesItsTime);
      When("the lecturer asks the helper {string}", asks);
      And("the lecturer asks the helper {string}", asks);
      And("the lecturer takes {string} out of the queue", (_, request: string) => helper.cancel(task(request).id));
      And("Claude answers", answers);
      Then("Claude shall have been asked {int} time", askedTimes);
      And("the queue shall hold {string} done and {string} cancelled", (_, first: string, second: string) => holds(_, first, "done", second, "cancelled"));
    });
  });

  Rule("If a queued task fails, then the Studio shall say why on that task and go on to the next.", ({ RuleScenario }) => {
    RuleScenario("Not allowed, then a question the guide answers", ({ Given, And, When, Then }) => {
      Given("Claude is chosen but not allowed to read the course", () => claude(false));
      And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
      When("the lecturer asks the helper to write {string}", writes);
      And("the lecturer asks the helper {string}", asks);
      And("the queue has finished", finished);
      Then("the queue shall hold {string} failed and {string} done", (_, first: string, second: string) => holds(_, first, "failed", second, "done"));
      And("the first task shall say why Claude can't read this course", () => expect(helper.tasks[0].said).toContain("Claude can't read this course yet"));
      And("the markdown editor shall hold {string}", editorHolds);
    });
    RuleScenario("Something unexpected goes wrong", ({ Given, And, When, Then }) => {
      Given("a companion that breaks on {string}", async (_, request: string) => {
        await claude(true);
        const working = companion;
        companion = {
          ask: (question, context) => working.ask(question, context),
          write: async (asked) => {
            if (asked === request) throw new Error("The model fell over.");
            throw new Error("unexpected");
          },
        };
        start();
      });
      And("the lecturer has the skeleton {string} open in the markdown editor", skeleton);
      When("the lecturer asks the helper to write {string}", writes);
      And("the lecturer asks the helper {string}", asks);
      And("the queue has finished", finished);
      Then("the queue shall hold {string} failed and {string} done", (_, first: string, second: string) => holds(_, first, "failed", second, "done"));
      And("the first task shall say {string}", (_, sentence: string) => expect(helper.tasks[0].said).toBe(sentence));
    });
  });

  /** Opening the side panel, as the Work queue button does; the panel marks what finished as seen when it shows. */
  const opensQueue = () => {
    helper.show(true);
    helper.seeAll();
  };
  const closesQueue = () => helper.show(false);
  const panelOpen = () => expect(helper.shown).toBe(true);
  const panelClosed = () => expect(helper.shown).toBe(false);

  Rule(
    "While AI assistance is on, the Studio shall offer a Work queue button on every screen that opens the helper's queue in a side panel of its own beside the course.",
    ({ RuleScenario }) => {
      RuleScenario("The button in the bar at the top of every screen", ({ Then, And }) => {
        Then("the bar at the top of every screen shall be given the queue only while the helper is shown", () => {
          const app = readFileSync("src/ui/App.svelte", "utf8");
          expect(app).toContain("const queue = $derived(prefs.helperShown ? helper.queue : undefined);");
          const shell = app.slice(app.indexOf('<div class="shell"'));
          expect(shell.split("\n")[1]).toContain(" {queue} ");
          expect(readFileSync("src/ui/components/NavBar.svelte", "utf8")).toContain("{#if queue}");
        });
        And("the side panel shall be part of the helper, so it is gone while AI assistance is off", () => {
          expect(readFileSync("src/ui/App.svelte", "utf8")).toContain("{#if prefs.helperShown}<Companion");
          expect(readFileSync("src/ui/components/Companion.svelte", "utf8")).toMatch(/\{#if queue\.shown\}\s*<QueuePanel/);
        });
      });
      RuleScenario("Opening and closing the side panel", ({ Given, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        When("the lecturer opens the work queue", opensQueue);
        Then("the work queue's side panel shall be open", panelOpen);
        When("the lecturer closes the work queue", closesQueue);
        Then("the work queue's side panel shall be closed", panelClosed);
      });
    },
  );

  Rule(
    "While the work queue's side panel is closed, the Work queue button shall show how many tasks are working, waiting, ready to put in, or finished and not yet seen.",
    ({ RuleScenario }) => {
      RuleScenario("Two answers finish while the lecturer works elsewhere", ({ Given, And, When, Then }) => {
        Given("Claude is chosen and allowed to read the course", allowed);
        And("the lecturer has opened and closed the work queue", () => (opensQueue(), closesQueue()));
        When("the lecturer asks the helper {string}, {string} and {string} one after another", async (_: unknown, ...questions: string[]) => {
          for (const question of questions) await asks(_, question);
        });
        And("the queue has finished", finished);
        Then("{int} tasks shall be finished and not yet seen", (_, count: number) => {
          expect(helper.fresh).toBe(count);
          expect(
            queueCount(
              helper.tasks.map((each) => each.state),
              helper.fresh,
            ),
          ).toBe(`${count} finished`);
        });
        When("the lecturer opens the work queue", opensQueue);
        Then("none shall be finished and not yet seen", () => expect(helper.fresh).toBe(0));
      });
    },
  );

  Rule("When the lecturer queues work for the first time since Studio opened, the Studio shall open the work queue's side panel.", ({ RuleScenario }) => {
    RuleScenario("The first request opens it, later ones leave it as the lecturer left it", ({ Given, When, Then, And }) => {
      Given("Claude is chosen and allowed to read the course", allowed);
      When("the lecturer asks the helper {string}", asks);
      Then("the work queue's side panel shall be open", panelOpen);
      When("the lecturer closes the work queue", closesQueue);
      And("the lecturer asks the helper {string}", asks);
      Then("the work queue's side panel shall be closed", panelClosed);
    });
  });

  Rule(
    "The work queue's side panel shall list the work going on, waiting or ready to put in first, in the order asked, then the finished work, newest first.",
    ({ RuleScenario }) => {
      RuleScenario("A mixed queue", ({ Then }) => {
        Then(
          "a queue of tasks {int} done, {int} working, {int} failed, {int} waiting and {int} ready shall list {int}, {int}, {int} and then {int}, {int}",
          (_: unknown, ...ids: number[]) => {
            const states: TaskState[] = ["done", "working", "failed", "waiting", "ready"];
            const lists = panelLists(ids.slice(0, 5).map((id, index) => ({ id, state: states[index] })));
            expect(lists.going.map((each) => each.id)).toEqual(ids.slice(5, 8));
            expect(lists.finished.map((each) => each.id)).toEqual(ids.slice(8));
          },
        );
      });
    },
  );

  Rule(
    "The Studio shall send the assistant one request at a time, whichever button, helper or queue it came from, and have every other request wait its turn.",
    ({ RuleScenario }) => {
      /** An assistant that holds each request until the step lets it answer, and records which it is working on. */
      let started: string[] = [];
      let pending: { what: string; answer: () => void; fail: () => void }[] = [];
      let lanes: AssistantPort;
      let page: Promise<string>;
      let titles: Promise<unknown>;
      const slowAssistant = () => {
        started = [];
        pending = [];
        const hold = <T>(what: string, value: T) =>
          new Promise<T>((resolve, reject) => {
            started.push(what);
            pending.push({ what, answer: () => resolve(value), fail: () => reject(new Error(`${what} failed`)) });
          });
        const slow = {
          capabilities: () => ({ modelId: "slow", local: true }),
          draft: () => hold("page", "# Flexbox"),
          suggest: () => hold("suggestion", [{ for: "talk-1", value: "Flexbox" }]),
        } as unknown as AssistantPort;
        lanes = oneAtATime(slow, new AssistantLane());
      };
      const writesPage = async () => {
        page = lanes.draft("page", "Fill in each heading");
        await settle();
      };
      const suggests = async () => {
        titles = lanes.suggest("title", {});
        await settle();
      };
      const finishes = async (how: "answer" | "fail") => {
        const first = pending.shift()!;
        first[how]();
        await settle();
      };

      RuleScenario("A suggestion asked while the helper is writing", ({ Given, When, And, Then }) => {
        Given("an assistant that takes its time", slowAssistant);
        When("the helper asks it to write a page", writesPage);
        And("a button asks it to suggest titles before it has finished", suggests);
        Then("the assistant shall be working on {int} request", (_, count: number) => expect(started).toEqual(["page"].slice(0, count)));
        When("the assistant finishes the page", () => finishes("answer"));
        Then("the assistant shall be working on the suggestion", () => expect(started).toEqual(["page", "suggestion"]));
        And("both shall have their answers", async () => {
          pending.shift()!.answer();
          expect(await page).toBe("# Flexbox");
          expect(await titles).toEqual([{ for: "talk-1", value: "Flexbox" }]);
        });
      });
      RuleScenario("A request that fails lets the next one go", ({ Given, When, And, Then }) => {
        Given("an assistant that takes its time", slowAssistant);
        When("the helper asks it to write a page", writesPage);
        And("a button asks it to suggest titles before it has finished", suggests);
        And("the page fails", async () => {
          const failed = expect(page).rejects.toThrow("page failed");
          await finishes("fail");
          await failed;
        });
        Then("the assistant shall be working on the suggestion", () => expect(started).toEqual(["page", "suggestion"]));
      });
      RuleScenario("Every assistant in the window goes through the one lane", ({ Then }) => {
        Then("each course's assistant shall be made through the one lane", () => {
          const main = readFileSync("src/main.ts", "utf8");
          expect(main).toContain("const assistantLane = windowLane;");
          expect(main.match(/chosenAssistant\(/g)).toHaveLength(1);
          expect(main).toMatch(/oneAtATime\(\s*chosenAssistant\(/);
        });
      });
    },
  );
});
