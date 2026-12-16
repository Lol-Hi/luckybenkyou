import { expect, test } from "@playwright/test";

test.describe("LuckyBenkyou Quiz E2E", () => {
  test("completes multiple-choice quiz flow with furigana and attribution", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Configure Your Quiz" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Contains data from OpenJLPT (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.",
      ),
    ).toBeVisible();

    await page.getByRole("radio", { name: "N5" }).check();
    await page.getByRole("button", { name: "Start Quiz" }).click();

    await expect(page.getByText("Question 1 of 2")).toBeVisible();
    await expect(page.locator("ruby rt").first()).toHaveText("みず");

    await page.getByRole("button", { name: "を" }).click();
    await expect(page.getByRole("status")).toContainText("Correct!");
    await page.getByRole("button", { name: "Next Question" }).click();

    await expect(page.getByText("Question 2 of 2")).toBeVisible();
    await expect(page.getByText("た-form")).toBeVisible();

    await page.getByRole("button", { name: /寝た/ }).click();
    await expect(page.getByRole("status")).toContainText("Correct!");
    await page.getByRole("button", { name: "View Summary" }).click();

    await expect(
      page.getByRole("heading", { name: "Quiz Complete" }),
    ).toBeVisible();
    await expect(page.getByText("2 / 2")).toBeVisible();
    await expect(page.getByText("100%")).toBeVisible();

    await page
      .getByRole("main")
      .getByRole("button", { name: "New Quiz" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Configure Your Quiz" }),
    ).toBeVisible();
  });

  test("completes typed quiz flow accepting kana answers", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("radio", { name: "Typed input" }).check();
    await page.getByRole("button", { name: "Start Quiz" }).click();

    await expect(page.getByText("Question 1 of 2")).toBeVisible();
    await page.getByLabel("Your answer").fill("を");
    await page.getByRole("button", { name: "Check Answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct!");
    await page.getByRole("button", { name: "Next Question" }).click();

    await expect(page.getByText("Question 2 of 2")).toBeVisible();
    await page.getByLabel("Your answer").fill("ねた");
    await page.getByRole("button", { name: "Check Answer" }).click();
    await expect(page.getByRole("status")).toContainText("Correct!");
    await page.getByRole("button", { name: "View Summary" }).click();

    await expect(page.getByText("2 / 2")).toBeVisible();
  });
});
