import { expect, test } from "@playwright/test";

test.describe("LuckyBenkyou Quiz E2E", () => {
  test("completes ruled-notebook quiz flow with dropdown, slider, furigana toggle, and summary pinning", async ({
    page,
  }) => {
    await page.goto("/");

    // Attribution and creator link
    await expect(
      page.getByText(
        "Contains data from OpenJLPT (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Lol-Hi" })).toBeVisible();

    // Disabled header controls
    await expect(
      page.getByRole("switch", { name: "Language" }),
    ).toBeDisabled();
    await expect(page.getByRole("button", { name: "Log In" })).toBeDisabled();

    // Dropdown selection
    await page.getByRole("button", { name: "Level" }).click();
    await page.getByRole("option", { name: "N5" }).click();

    // Grammar checkbox validation
    const grammarCheckbox = page.getByRole("checkbox", { name: "Grammar" });
    await grammarCheckbox.uncheck({ force: true });
    await expect(
      page.getByText("Select at least one quiz type to start."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();
    await grammarCheckbox.check({ force: true });
    await expect(page.getByRole("button", { name: "Start" })).toBeEnabled();

    // Slider bounds check
    const minusBtn = page.getByRole("button", {
      name: "Decrease quiz length",
    });
    const plusBtn = page.getByRole("button", {
      name: "Increase quiz length",
    });
    await expect(minusBtn).toBeDisabled();
    await plusBtn.click();
    await expect(
      page.getByRole("slider", { name: "Quiz Length" }),
    ).toHaveAttribute("aria-valuenow", "3");
    await minusBtn.click();
    await expect(minusBtn).toBeDisabled();

    await page.getByRole("button", { name: "Start" }).click();

    // Question 1: Select -> Check -> Correct stamp
    await expect(page.getByText("Question 1 of 2")).toBeVisible();
    await expect(page.locator("ruby rt").first()).toHaveText("みず");

    // Toggle Show Furigana off and back on
    const furiganaSwitch = page.getByRole("switch", { name: "Show Furigana" });
    await furiganaSwitch.click();
    await expect(page.locator("ruby rt")).toHaveCount(0);
    await furiganaSwitch.click();
    await expect(page.locator("ruby rt").first()).toHaveText("みず");

    await page.getByRole("button", { name: "を" }).click();
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("status")).toContainText("正解!");
    await page.getByRole("button", { name: "Next Question" }).click();

    // Question 2: Select wrong -> Check -> Wrong stamp
    await expect(page.getByText("Question 2 of 2")).toBeVisible();
    await expect(page.getByText("た-form")).toBeVisible();

    await page.getByRole("button", { name: /寝る/ }).click();
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.getByRole("status")).toContainText("ミス");
    await page.getByRole("button", { name: "View Summary" }).click();

    // Summary: Score & hover/click pinning
    await expect(page.getByText("Your Score:")).toBeVisible();
    await expect(page.getByText("1 / 2")).toBeVisible();
    await expect(
      page.getByText("Hover or click a stamp to review the question!"),
    ).toBeVisible();

    const q2Stamp = page.getByRole("button", {
      name: "Question 2: Incorrect",
    });
    await q2Stamp.click();
    await expect(q2Stamp).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Correct answer: 寝た (ねた)")).toBeVisible();

    await page.getByRole("button", { name: "New Quiz!" }).click();
    await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  });
});
