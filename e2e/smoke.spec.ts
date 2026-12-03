import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Smoke test (spec §17.6). Run with FATHOM_FAST_TIMERS=1 (set by playwright.config.ts):
 * 300 ms preview, 3 s answer window.
 */

type PromptFile = { text: string; answers: { name: string }[] };
const PROMPTS_DIR = path.join(process.cwd(), "data", "prompts");
const answersByText = new Map<string, string[]>(
  fs
    .readdirSync(PROMPTS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(PROMPTS_DIR, f), "utf8")) as PromptFile)
    .map((p) => [p.text, p.answers.map((a) => a.name)]),
);

async function currentPrompt(page: Page) {
  const el = page.getByTestId("prompt-text");
  await expect(el).toBeVisible();
  return (await el.textContent())!.trim();
}

/** Types a known valid answer for whatever prompt is on screen. */
async function answerCorrectly(page: Page) {
  const prompt = await currentPrompt(page);
  const answers = answersByText.get(prompt);
  expect(answers, `prompt "${prompt}" should exist in data/prompts`).toBeTruthy();
  const input = page.getByLabel("Your answer");
  await expect(input).toBeEnabled(); // preview over
  await input.fill(answers![0]);
  await input.press("Enter");
  await expect(page.getByTestId("reveal")).toBeVisible();
  await expect(page.getByTestId("reveal")).not.toContainText("Miss");
  return answers![0];
}

test("daily dive: answer, restart, timeout, finish, results, dive again", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "FATHOM" })).toBeVisible();
  await page.getByTestId("begin").click();

  // Round 1: a known valid answer
  await expect(page.getByTestId("prompt-counter")).toHaveText("Prompt 1/7");
  const firstPrompt = await currentPrompt(page);
  await answerCorrectly(page);
  await expect(page.getByTestId("hud-score")).not.toHaveText("0");
  const firstAttemptUrl = page.url();

  // Restart from the reveal state, via the confirm dialog
  await page.getByRole("button", { name: "↻ Restart dive" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Restart this dive? Your current progress will be discarded.");
  await dialog.getByRole("button", { name: "Restart" }).click();
  await expect(page.getByTestId("prompt-counter")).toHaveText("Prompt 1/7");
  await expect(page.getByTestId("prompt-text")).toHaveText(firstPrompt);
  await expect(page.getByTestId("hud-score")).toHaveText("0");
  expect(page.url()).not.toBe(firstAttemptUrl);

  // Round 1 again: type nothing and let the clock run out
  await expect(page.getByLabel("Your answer")).toBeEnabled();
  const reveal = page.getByTestId("reveal");
  await expect(reveal).toBeVisible({ timeout: 10_000 });
  await expect(reveal).toContainText("The clock beat you to it.");
  await page.getByRole("button", { name: "Descend" }).click();

  // Rounds 2–7
  for (let i = 2; i <= 7; i++) {
    await expect(page.getByTestId("prompt-counter")).toHaveText(`Prompt ${i}/7`);
    await answerCorrectly(page);
    await page.getByRole("button", { name: i < 7 ? "Descend" : "Surface" }).click();
  }

  // Results
  const results = page.getByTestId("results");
  await expect(results).toBeVisible();
  const score = Number(await page.getByTestId("total-score").textContent());
  expect(score).toBeGreaterThan(0);
  await expect(page.getByTestId("verdict")).not.toBeEmpty();
  await expect(page.getByTestId("official-label")).toHaveText("practice"); // restarted dive
  const share = (await page.getByTestId("share-text").textContent())!;
  expect(share).toMatch(new RegExp(`^Fathom #\\d+ ↻ 🪼 ${score}\\n`));
  expect(share.split("\n")[1]).toMatch(/^⚫/u);

  // The Haul opens after completion
  await page.getByRole("button", { name: /^1/ }).first().click();
  await expect(page.getByText("The Haul")).toBeVisible();

  // Dive again → new attempt, back at prompt 1
  const resultsUrl = page.url();
  await page.getByRole("button", { name: "Dive again" }).click();
  await expect(page.getByTestId("prompt-counter")).toHaveText("Prompt 1/7");
  await expect(page.getByTestId("prompt-text")).toHaveText(firstPrompt);
  expect(page.url()).not.toBe(resultsUrl);

  expect(errors.filter((e) => !/Download the React DevTools/.test(e))).toEqual([]);
});
