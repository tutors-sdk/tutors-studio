/**
 * Takes the Studio guide's screenshots from Studio's browser preview (ADR 0072):
 *
 *   pnpm guide shots [--url http://localhost:1420] [--only name,name]
 *
 * Each picture lands in the guide course's `img/` folder that shows it, named in SHOTS below, so the
 * guide shows the screens as they are on main. Without --url it starts the preview itself.
 *
 * A few screens exist only in the desktop app, so their pictures were taken from it (tauri-driver, see
 * docs/testing.md) and are not retaken here: the start screen with Open the Studio guide (start.png),
 * the guide open in Studio (guide-in-studio.png), Settings and Check and publish in Advanced mode
 * (settings-advanced.png, check-advanced.png), the assistant switch (agent-switches.png), Tutors on this
 * computer (tutors-setting.png) and View my course in Tutors (view-in-tutors.png).
 */
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "..");
const guide = join(root, "guide");
const size = { width: 1280, height: 800 };

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Puts the helper away, when it is speaking, so it covers nothing. */
async function quietHelper(page: Page): Promise<void> {
  const notNow = button(page, "Not now");
  if (await notNow.isVisible().catch(() => false)) await notNow.click();
}

async function start(page: Page, url: string, query = ""): Promise<void> {
  await page.goto(`${url}${query}`);
  await button(page, "Start a new course").waitFor();
  await page.waitForTimeout(400);
}

/** Web Development II, made fresh in memory, open on its course home. */
async function webDev(page: Page, url: string): Promise<void> {
  await start(page, url);
  await quietHelper(page);
  await button(page, "Start a new course").click();
  await button(page, "More ways to start a course").click();
  await page.locator("#name").fill("Web Development II");
  await page.locator("#lecturer").fill("A. Lecturer");
  await page.getByText("I'll find my own way").click();
  await button(page, "Continue").click();
  await page.locator("#example").selectOption("web-dev-2");
  await button(page, "Create course").click();
  await page.getByText("Everything checks out.").first().waitFor();
  await page.waitForTimeout(500);
  await quietHelper(page);
}

/** A Lecture and lab course made in guided mode, open at the guide's first step. */
async function guided(page: Page, url: string): Promise<void> {
  await start(page, url);
  await quietHelper(page);
  await button(page, "Start a new course").click();
  await button(page, "More ways to start a course").click();
  await page.locator("#name").fill("Web Development II");
  await page.locator("#lecturer").fill("A. Lecturer");
  await page.getByText("Guide me, week by week").click();
  await button(page, "Continue").click();
  await page.getByText("Lecture and lab", { exact: true }).click();
  await button(page, "Create course").click();
  await page
    .getByText(/^Guided/i)
    .first()
    .waitFor();
  await page.waitForTimeout(500);
  await quietHelper(page);
}

/** The sample course in the preview, with its one thing to fix. */
async function sample(page: Page, url: string): Promise<void> {
  await start(page, url);
  await quietHelper(page);
  await button(page, "Load a course").click();
  await page.getByText("Won't be published").first().waitFor();
  await page.waitForTimeout(400);
}

async function advanced(page: Page): Promise<void> {
  await button(page, "Settings").first().click();
  const toggle = page.getByLabel("Advanced mode");
  if (!(await toggle.isChecked())) await toggle.check();
  const yes = page.getByRole("button", { name: /Turn it on/ });
  if (await yes.isVisible().catch(() => false)) await yes.click();
  await button(page, "Done").click();
  await page.waitForTimeout(300);
}

/** Week 1 of Web Development II, from the contents (its button carries the folder name in Advanced mode). */
async function weekOne(page: Page): Promise<void> {
  await page
    .getByRole("button", { name: /^1: Introducing Javascript/ })
    .first()
    .click();
  await page.waitForTimeout(300);
}

async function scrollTo(page: Page, text: string | RegExp): Promise<void> {
  await page
    .getByText(text)
    .first()
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
}

/** Every screenshot: where it goes in the guide, and how to reach the screen from a fresh preview. */
const SHOTS: Record<string, { file: string; take: (page: Page, url: string) => Promise<void> }> = {
  "new-course": {
    file: "topic-02-first-course/book-01-first-course/img/new-course.png",
    take: async (page, url) => {
      await start(page, url);
      await quietHelper(page);
      await button(page, "Start a new course").click();
      await button(page, "More ways to start a course").click();
      await page.locator("#name").fill("Web Development II");
      await page.locator("#lecturer").fill("A. Lecturer");
    },
  },
  "guided-week": {
    file: "topic-02-first-course/book-01-first-course/img/guided-week.png",
    take: guided,
  },
  "guided-lab": {
    file: "topic-03-add-and-write/book-01-adding-material/img/guided-lab.png",
    take: async (page, url) => {
      await guided(page, url);
      const upload = page.getByRole("button", { name: "Upload your lab content" });
      for (let step = 0; step < 4 && !(await upload.isVisible().catch(() => false)); step++) {
        await button(page, "Skip for now").click();
        await page.waitForTimeout(500);
      }
      await upload.waitFor();
      await page.waitForTimeout(400);
      await quietHelper(page);
    },
  },
  "upload-slides": {
    file: "topic-03-add-and-write/book-01-adding-material/img/upload-slides.png",
    take: async (page, url) => {
      await guided(page, url);
      await button(page, "Leave the guide").click();
      await page
        .getByRole("button", { name: /Week 1 lecture/ })
        .first()
        .click();
      await page.getByRole("button", { name: "Upload your slides (PDF)" }).waitFor();
      await page.waitForTimeout(400);
      await quietHelper(page);
    },
  },
  "reference-course": {
    file: "topic-02-first-course/book-01-first-course/img/reference-course.png",
    take: async (page, url) => {
      await start(page, url);
      await quietHelper(page);
      await button(page, "Start a new course").click();
      await button(page, "More ways to start a course").click();
      await page.locator("#name").fill("Web Development II");
      await button(page, "Continue").click();
      await page.locator("#example").selectOption("web-dev-2");
      await page.waitForTimeout(300);
    },
  },
  "course-home": {
    file: "topic-02-first-course/book-01-first-course/img/course-home.png",
    take: webDev,
  },
  week: {
    file: "topic-03-add-and-write/book-01-adding-material/img/week.png",
    take: async (page, url) => {
      await webDev(page, url);
      await weekOne(page);
      await page.waitForTimeout(400);
    },
  },
  "add-to-week": {
    file: "topic-03-add-and-write/book-01-adding-material/img/add-to-week.png",
    take: async (page, url) => {
      await webDev(page, url);
      await weekOne(page);
      await scrollTo(page, "Add to this topic");
    },
  },
  dropped: {
    file: "topic-03-add-and-write/book-01-adding-material/img/dropped.png",
    take: async (page, url) => {
      await webDev(page, url);
      await weekOne(page);
      await page
        .locator("input[type=file][multiple]")
        .first()
        .setInputFiles([pdf("review.pdf"), pdf("js-background.pdf")]);
      await button(page, "Put it back").waitFor();
      await page.waitForTimeout(400);
    },
  },
  write: {
    file: "topic-03-add-and-write/book-02-writing-pages/img/write.png",
    take: async (page, url) => {
      await webDev(page, url);
      await weekOne(page);
      await button(page, "Edit the card").click();
      const line = page.getByLabel("The line under the title");
      await line.waitFor();
      await line.fill("Why JavaScript, where it runs, and your first program in the browser and in Node.");
      await page.waitForTimeout(300);
    },
  },
  "save-plan": {
    file: "topic-03-add-and-write/book-02-writing-pages/img/save-plan.png",
    take: async (page, url) => {
      await SHOTS.write.take(page, url);
      await button(page, "Save").click();
      await button(page, "Save the card").waitFor();
      await page.waitForTimeout(300);
    },
  },
  "lab-steps": {
    file: "topic-03-add-and-write/book-02-writing-pages/img/lab-steps.png",
    take: async (page, url) => {
      await webDev(page, url);
      await weekOne(page);
      await page
        .getByRole("button", { name: /^Unit\s+Introducing Javascript/ })
        .first()
        .click();
      await page
        .getByRole("button", { name: /^Lab\s/ })
        .first()
        .click();
      await page.getByText("Steps").first().waitFor();
      await scrollTo(page, "Steps");
    },
  },
  quiz: {
    file: "topic-03-add-and-write/book-02-writing-pages/img/quiz.png",
    take: async (page, url) => {
      await webDev(page, url);
      await weekOne(page);
      await button(page, "Add a quiz").click();
      await page.getByLabel("Title").first().fill("Check your JavaScript");
      await page.waitForTimeout(300);
    },
  },
  "not-published": {
    file: "topic-04-arrange-and-publish/note-01-arranging/img/not-published.png",
    take: async (page, url) => {
      await sample(page, url);
      await page
        .getByRole("button", { name: /^Week 3/ })
        .first()
        .click();
      await page.waitForTimeout(400);
    },
  },
  "make-visible": {
    file: "topic-04-arrange-and-publish/note-01-arranging/img/make-visible.png",
    take: async (page, url) => {
      await SHOTS["not-published"].take(page, url);
      await page.getByRole("button", { name: /^Make it a week/ }).click();
      await page.getByRole("button", { name: "Make it visible" }).waitFor();
      await page.waitForTimeout(300);
    },
  },
  changes: {
    file: "topic-04-arrange-and-publish/note-02-undo/img/changes.png",
    take: async (page, url) => {
      await SHOTS.dropped.take(page, url);
      await button(page, "Changes").click();
      await page.waitForTimeout(400);
    },
  },
  check: {
    file: "topic-04-arrange-and-publish/book-01-check-and-publish/img/check.png",
    take: async (page, url) => {
      await sample(page, url);
      await button(page, "Check and publish").click();
      await page.waitForTimeout(500);
    },
  },
  "check-ready": {
    file: "topic-04-arrange-and-publish/book-01-check-and-publish/img/check-ready.png",
    take: async (page, url) => {
      await webDev(page, url);
      await button(page, "Check and publish").click();
      await page.waitForTimeout(500);
    },
  },
  library: {
    file: "topic-05-term-and-library/note-02-library/img/library.png",
    take: async (page, url) => {
      await start(page, url);
      await quietHelper(page);
      await button(page, "Your library").first().click();
      await page.getByText("Ready to use").first().waitFor();
      await page.waitForTimeout(600);
    },
  },
  "course-details": {
    file: "topic-05-term-and-library/note-01-term/img/course-details.png",
    take: async (page, url) => {
      await webDev(page, url);
      await scrollTo(page, "Course details");
    },
  },
  helper: {
    file: "topic-01-welcome/note-01-how-studio-works/img/helper.png",
    take: async (page, url) => {
      await sample(page, url);
      await page.waitForTimeout(400);
    },
  },
  settings: {
    file: "topic-06-advanced/note-01-advanced-mode/img/settings.png",
    take: async (page, url) => {
      await start(page, url);
      await quietHelper(page);
      await button(page, "Settings").first().click();
      await page.waitForTimeout(400);
    },
  },
  "markdown-editor": {
    file: "topic-06-advanced/note-01-advanced-mode/img/markdown-editor.png",
    take: async (page, url) => {
      await webDev(page, url);
      await advanced(page);
      await page.getByRole("button", { name: "Edit the markdown" }).last().click();
      await page.waitForTimeout(500);
    },
  },
  assistant: {
    file: "topic-06-advanced/book-01-ai-agents/img/assistant.png",
    take: async (page, url) => {
      await start(page, url);
      await quietHelper(page);
      await advanced(page);
      await button(page, "Settings").first().click();
      await scrollTo(page, "Assistant");
    },
  },
};

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const at = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const only = at("--only")?.split(",");
  let url = at("--url");
  const server = url ? null : await createServer({ root, server: { port: 1422, strictPort: false }, logLevel: "warn" });
  if (server) {
    await server.listen();
    url = server.resolvedUrls?.local[0];
  }
  if (!url) throw new Error("The browser preview did not start.");
  url = url.replace(/\/$/, "");
  const browser = await chromium.launch();
  const failed: string[] = [];
  try {
    for (const [name, shot] of Object.entries(SHOTS)) {
      if (only && !only.includes(name)) continue;
      const context = await browser.newContext({ viewport: size, colorScheme: "light", reducedMotion: "reduce" });
      // The browser preview is a first install every time: skip the welcome (STU-0411), as a lecturer who has been here before.
      await context.addInitScript(() => {
        const key = "tutors-studio.settings";
        localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? "{}"), welcomed: true }));
      });
      const page = await context.newPage();
      try {
        await shot.take(page, url);
        const file = join(guide, shot.file);
        mkdirSync(dirname(file), { recursive: true });
        await page.screenshot({ path: file });
        console.log(`${name}: ${shot.file}`);
      } catch (error) {
        failed.push(`${name}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await server?.close();
  }
  if (failed.length > 0) {
    console.error(`These screenshots failed:\n${failed.join("\n")}`);
    process.exitCode = 1;
  }
}

await main();
