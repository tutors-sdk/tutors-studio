import { describeFeature, loadFeature } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import { MemoryFileSystem } from "../../src/adapters/fs/memory/memory-fs.ts";
import { noAssistant } from "../../src/adapters/assistant/none/none-assistant.ts";
import { courseRules } from "../../src/adapters/rules/course-rules/course-rules-adapter.ts";
import { LocalTelemetry } from "../../src/adapters/telemetry/local/local-telemetry.ts";
import { runHeadless, runPicture } from "../../src/adapters/cli/headless/headless.ts";
import { createAuthoring } from "../../src/application/use-cases/authoring.ts";
import { SETTINGS_WORDS } from "../../src/domain/course-settings.ts";
import { readFileSync } from "node:fs";
import { VIDEO_WORDS } from "../../src/domain/card-video.ts";

const feature = await loadFeature("spec/features/course-details.feature");

describeFeature(feature, ({ Rule }) => {
  let fs: MemoryFileSystem;
  let before: Record<string, string>;
  let lines: string[];
  const authoring = () => createAuthoring({ fs, rules: courseRules, assistant: noAssistant, telemetry: new LocalTelemetry(), newId: () => "plan-1" });

  const course = (_: unknown, title: string, credits: string) => {
    fs = new MemoryFileSystem({
      "course.md": `# ${title}\n\nWelcome.\n`,
      "properties.yaml": `icon:\n  type: fluent-color:book-open-lightbulb-24\ncredits: ${credits}\n`,
      "netlify.toml": '[build]\n  publish = "json"\n',
      "topic-01/topic.md": "---\nicon:\n  type: fluent-color:book-24\n---\n\n# Week 1\n\nThe web.\n",
      "topic-01/topic.png": "PNG",
      "topic-02/topic.md": "---\nicon:\n  type: fluent-color:book-24\n---\n\n# Week 2\n",
      "topic-02/talk-01-css/talk.md": "# CSS\n",
      "topic-02/talk-01-css/talk.pdf": "%PDF",
    });
    before = fs.snapshot();
  };
  const details = async (_: unknown, words: string) => {
    lines = [];
    await runHeadless(authoring(), "details", (line) => lines.push(line), words);
  };
  const choose = async (folder: string, name: string) => {
    lines = [];
    await runPicture(authoring(), folder, { path: name, bytes: new TextEncoder().encode("PICTURE") }, (line) => lines.push(line));
  };
  const printed = (_: unknown, line: string) => expect(lines).toContain(line);
  const has = (_: unknown, path: string) => expect(Object.keys(fs.snapshot())).toContain(path);
  const reads = (_: unknown, path: string, text: string) => expect(fs.snapshot()[path]).toBe(text.replace(/\\n/g, "\n"));
  const unchanged = () => expect(fs.snapshot()).toEqual(before);
  const given = "a two-week course called {string} by {string}";

  Rule(
    "When a lecturer changes the course's title or credits, the Studio shall show a plan that rewrites only the course page's title line and the credits line in properties.yaml.",
    ({ RuleScenario }) => {
      RuleScenario("A new title and credits", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer sets the details {string}", details);
        Then("the command shall print {string}", printed);
        And("{string} shall read {string}", reads);
        And("the properties shall read {string}", (_, text: string) => reads(_, "properties.yaml", text));
      });
      RuleScenario("Nothing different", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer sets the details {string}", details);
        Then("the command shall print {string}", printed);
        And("the course shall be as it was", unchanged);
      });
    },
  );

  Rule("When a lecturer gives the course a start date, the Studio shall show a plan that writes a calendar dating each week of the course from that day.", ({ RuleScenario }) => {
    RuleScenario("Teaching starts on 25 January", ({ Given, When, Then, And }) => {
      Given(given, course);
      When("the lecturer sets the details {string}", details);
      Then("the calendar shall date week 1 from {string} and week 2 from {string}", (_, first: string, second: string) => {
        const calendar = fs.snapshot()["calendar.yaml"];
        expect(calendar).toContain(`- date: ${first}\n    week: 1`);
        expect(calendar).toContain(`- date: ${second}\n    week: 2`);
        expect(calendar).not.toContain("week: 3");
      });
      And("the details shall say the course starts on {string}", async (_, start: string) => {
        expect((await authoring().courseDetails()).start).toBe(start);
      });
    });
    RuleScenario("Not a date", ({ Given, When, Then }) => {
      Given(given, course);
      When("the lecturer sets the details {string}", details);
      Then("the command shall print {string}", printed);
    });
  });

  Rule(
    "When a lecturer chooses a picture for a card, the Studio shall show a plan that copies it into the item's folder, moves any earlier picture to the bin, and takes out an icon that would show instead.",
    ({ RuleScenario }) => {
      RuleScenario("A picture for week 1", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer chooses {string} as the picture for {string}", (_, name: string, folder: string) => choose(folder, name));
        Then("the course shall have {string}", has);
        And("the bin shall hold {string}", (_, name: string) => has(_, `.tutors-bin/${name}`));
        And("{string} shall read {string}", reads);
      });
      RuleScenario("A picture for the course", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer chooses {string} as the picture for the course", (_, name: string) => choose("", name));
        Then("the course shall have {string}", has);
        And("{string} shall read {string}", reads);
      });
    },
  );

  Rule("If a lecturer chooses a file that is not a picture for a card, then the Studio shall change nothing and name the kinds of file a card can show.", ({ RuleScenario }) => {
    RuleScenario("A PDF chosen as a picture", ({ Given, When, Then, And }) => {
      Given(given, course);
      When("the lecturer chooses {string} as the picture for {string}", (_, name: string, folder: string) => choose(folder, name));
      Then("the command shall print {string}", printed);
      And("the course shall be as it was", unchanged);
    });
  });

  Rule(
    "The Studio shall draw each card in the course with the picture, icon or usual icon Tutors shows on it, on its list and beside the picture's file name.",
    ({ RuleScenario }) => {
      RuleScenario("What each card shows", ({ Given, Then, And }) => {
        Given(given, course);
        Then("the card for {string} shall draw the picture {string}", async (_, folder: string, name: string) => {
          expect(await authoring().cardPicture(folder)).toEqual({ kind: "picture", name, image: `data:image/png;base64,${btoa("PNG")}` });
        });
        And("the card for {string} shall show the icon {string}", async (_, folder: string, icon: string) => {
          expect(await authoring().cardPicture(folder)).toEqual({ kind: "icon", icon });
        });
        And("the card for {string} shall show the usual icon", async (_, folder: string) => {
          expect(await authoring().cardPicture(folder)).toEqual({ kind: "usual" });
        });
        And("the list in {string} shall show the usual icon for {string}", async (_, folder: string, item: string) => {
          expect((await authoring().cardPictures(folder))[item]).toEqual({ kind: "usual" });
        });
      });
    },
  );

  Rule(
    "When a lecturer chooses an icon for a card, the Studio shall show a plan that writes the icon's Iconify name into the card's settings and moves any picture in its folder to the bin.",
    ({ RuleScenario }) => {
      const chooseIcon = async (folder: string, icon: string) => {
        lines = [];
        await runHeadless(authoring(), "icon", (line) => lines.push(line), `${folder} ${icon}`);
      };
      const beginsWithIcon = (_: unknown, path: string, icon: string) =>
        expect(fs.snapshot()[path]).toMatch(path.endsWith(".yaml") ? new RegExp(`^icon:\\n  type: "${icon}"\\n`) : new RegExp(`^---\\nicon:\\n  type: "${icon}"\\n---\\n`));
      RuleScenario("An icon for week 1, which had a picture", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer chooses the icon {string} for {string}", (_, icon: string, folder: string) => chooseIcon(folder, icon));
        Then("the command shall print {string}", printed);
        And("{string} shall begin with the icon {string}", beginsWithIcon);
        And("the course shall have {string}", has);
      });
      RuleScenario("An icon for the course", ({ Given, When, Then }) => {
        Given(given, course);
        When("the lecturer chooses the icon {string} for the course", (_, icon: string) => chooseIcon("", icon));
        Then("{string} shall begin with the icon {string}", beginsWithIcon);
      });
    },
  );

  const addsVideo = async (address: string, folder: string, start = "", end = "") => {
    lines = [];
    await runHeadless(authoring(), "video", (line) => lines.push(line), [folder, address, start, end].join(" ").trim());
  };
  const addVideo = (_: unknown, address: string, folder: string) => addsVideo(address, folder);
  const addPart = (_: unknown, address: string, start: string, end: string, folder: string) => addsVideo(address, folder, start, end === "" ? "" : end);
  const plays = async (_: unknown, folder: string, id: string) => expect((await authoring().cardVideo(folder))?.id).toBe(id);

  Rule(
    "When a lecturer adds a video to a lecture's, lab's or topic's card, the Studio shall show a plan that writes the video's id into the folder's videoid file, where Tutors gives the card a video button.",
    ({ RuleScenario }) => {
      RuleScenario("A YouTube video on a lecture", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer adds the video {string} to {string}", addVideo);
        Then("the command shall print {string}", printed);
        And("{string} shall read {string}", reads);
        And("the card for {string} shall play {string}", plays);
      });
      RuleScenario("A HEAnet video on a topic", ({ Given, When, Then }) => {
        Given(given, course);
        When("the lecturer adds the video {string} to {string}", addVideo);
        Then("{string} shall read {string}", reads);
      });
    },
  );

  Rule("When a lecturer gives a card's video a start or stop time, the Studio shall write the part to play after the video's id, as Tutors reads it.", ({ RuleScenario }) => {
    RuleScenario("Part of a video, as tutors-starter plays it", ({ Given, When, Then, And }) => {
      Given(given, course);
      When("the lecturer adds the video {string} from {string} to {string} to {string}", addPart);
      Then("the command shall print {string}", printed);
      And("{string} shall read {string}", reads);
    });
  });

  Rule("When a lecturer takes a card's video off, the Studio shall show a plan that moves its videoid file to the bin.", ({ RuleScenario }) => {
    RuleScenario("Taking a lecture's video off", ({ Given, When, Then, And }) => {
      Given(given, course);
      And("the lecturer has added the video {string} to {string}", addVideo);
      When("the lecturer takes the video off {string}", async (_, folder: string) => {
        lines = [];
        await runHeadless(authoring(), "video-off", (line) => lines.push(line), folder);
      });
      Then("the command shall print {string}", printed);
      And("the course shall have {string}", has);
      And("the card for {string} shall play no video", async (_, folder: string) => expect(await authoring().cardVideo(folder)).toBeNull());
    });
  });

  Rule(
    "If a lecturer gives a video an address Studio can't read, a time that isn't a time, or a stop before its start, then the Studio shall say what to give instead and change nothing.",
    ({ RuleScenario }) => {
      RuleScenario("Not a video's address", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer adds the video {string} to {string}", async (_, address: string, folder: string) => {
          lines = [];
          await runHeadless(authoring(), "video", (line) => lines.push(line), `${folder} ${address.replace(/\s+/g, "-")}`);
        });
        Then("the command shall print {string}", printed);
        And("the course shall be as it was", unchanged);
      });
      RuleScenario("A stop before the start", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer adds the video {string} from {string} to {string} to {string}", addPart);
        Then("the command shall print {string}", printed);
        And("the course shall be as it was", unchanged);
      });
      RuleScenario("Not a time", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer adds the video {string} from {string} to {string} to {string}", addPart);
        Then("the command shall say {string} is not a time for the start", (_, text: string) => expect(lines).toContain(VIDEO_WORDS.badTime("the start", text)));
        And("the course shall be as it was", unchanged);
      });
    },
  );

  const saveSettings = async (_: unknown, words: string) => {
    lines = [];
    await runHeadless(authoring(), "settings", (line) => lines.push(line), words);
  };
  const linked = () => {
    fs = new MemoryFileSystem({
      "course.md": "# Web Development\n",
      "properties.yaml": "credits: Leigh\nmoodle: https://moodle.wit.ie\nslack: https://slack.com\n",
      "netlify.toml": '[build]\n  publish = "json"\n',
      "topic-01/topic.md": "# Week 1\n",
    });
    before = fs.snapshot();
  };

  Rule(
    "When a lecturer gives the course a Moodle page, Slack channel, Teams or Zoom meeting, YouTube channel, podcast or source on GitHub, the Studio shall show a plan that writes each address as its own line in properties.yaml and keeps every other line as it was.",
    ({ RuleScenario }) => {
      RuleScenario("Moodle, Slack and the source, as tutors-starter has them", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer saves the settings {string}", saveSettings);
        Then("the command shall print {string}", printed);
        And("{string} shall read {string}", reads);
      });
      RuleScenario("A Teams meeting's long address is kept whole", ({ Given, When, Then }) => {
        Given(given, course);
        When("the lecturer saves the settings {string}", saveSettings);
        Then("the course's Teams meeting shall read {string}", async (_, address: string) => expect((await authoring().courseSettings()).links.teams).toBe(address));
      });
      RuleScenario("The settings form on the course home", ({ Given, Then }) => {
        let detail = "";
        Given("how the course home is drawn", () => {
          detail = readFileSync("src/ui/components/NodeDetail.svelte", "utf8");
        });
        Then("the course home shall offer the course's links and settings, each saved through a plan", () =>
          expect(detail).toContain("<CourseSettingsForm read={arrange.settings} reading={arrange.root} onSave={(wanted) => arrange.onPropose(planSettings(wanted))} />"),
        );
      });
    },
  );

  Rule("When a lecturer clears one of the course's links, the Studio shall show a plan that takes only that link's line out of properties.yaml.", ({ RuleScenario }) => {
    RuleScenario("Slack taken off", ({ Given, When, Then, And }) => {
      Given("a two-week course with Moodle and Slack links", linked);
      When("the lecturer saves the settings {string}", saveSettings);
      Then("the command shall print {string}", printed);
      And("{string} shall read {string}", reads);
    });
  });

  Rule(
    "When a lecturer changes whether slides open over the page, whether the course is published as text for AI tools, or the course it belongs to, the Studio shall show a plan that writes lightboxpdf, llm or parent in properties.yaml as Tutors reads them.",
    ({ RuleScenario }) => {
      RuleScenario("The starter's switches", ({ Given, When, Then }) => {
        Given("a two-week course with Moodle and Slack links", linked);
        When("the lecturer saves the settings {string}", saveSettings);
        Then("{string} shall read {string}", reads);
        When("the lecturer then saves the settings {string}", saveSettings);
        Then("{string} shall read at last {string}", reads);
      });
    },
  );

  Rule(
    "If one of the course's links isn't a full https address, or the course it belongs to isn't a Tutors course, then the Studio shall say what to give and propose no plan.",
    ({ RuleScenario }) => {
      RuleScenario("Addresses Studio can't use", ({ Given, When, Then, And }) => {
        Given(given, course);
        When("the lecturer saves the settings {string}", saveSettings);
        Then("the command shall print {string}", printed);
        When("the lecturer then saves the settings {string}", saveSettings);
        Then("the command shall print the words for {string} not being a Tutors course", (_, text: string) => expect(lines.join("\n")).toContain(SETTINGS_WORDS.notACourse(text)));
        And("nothing in the course shall be different", unchanged);
      });
    },
  );
});
