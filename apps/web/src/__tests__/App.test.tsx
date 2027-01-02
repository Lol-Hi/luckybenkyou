import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { App } from "../App.js";
import { server } from "../mocks/server.js";

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

describe("LuckyBenkyou Web App", () => {
  it("runs a full multiple-choice quiz with furigana toggle and summary pinning", async () => {
    const user = userEvent.setup();
    renderApp();

    // Footer attribution & creator link
    expect(
      screen.getByText(
        /Contains data from OpenJLPT \(CC BY-SA 4\.0\), which uses JMdict and KANJIDIC2 \(EDRDG\), Jonathan Waller's JLPT lists, and Tatoeba\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Lol-Hi" })).toHaveAttribute(
      "href",
      "https://github.com/Lol-Hi/luckybenkyou",
    );

    // Header controls: Show Furigana ON by default, Language & Log In disabled
    const furiganaSwitch = screen.getByRole("switch", {
      name: "Show Furigana",
    });
    expect(furiganaSwitch).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("switch", { name: "Language" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Log In" })).toBeDisabled();

    // Setup loads meta
    const startButton = await screen.findByRole("button", { name: "Start" });
    expect(screen.getByRole("checkbox", { name: "Grammar" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Vocabulary" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Kanji" })).toBeDisabled();

    // Open Level dropdown and confirm N5 option
    const levelDropdown = screen.getByRole("button", { name: "Level" });
    await user.click(levelDropdown);
    const listbox = screen.getByRole("listbox", { name: "Level" });
    await user.click(within(listbox).getByRole("option", { name: "N5" }));

    await user.click(startButton);

    // Question 1: select then check
    expect(await screen.findByText("Question 1 of 2")).toBeInTheDocument();
    expect(
      Array.from(document.querySelectorAll("ruby rt")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["みず", "の"]);

    // Toggle Show Furigana OFF -> no <rt> elements
    await user.click(furiganaSwitch);
    expect(document.querySelectorAll("ruby rt")).toHaveLength(0);
    // Toggle back ON
    await user.click(furiganaSwitch);
    expect(document.querySelectorAll("ruby rt").length).toBeGreaterThan(0);

    const checkBtn = screen.getByRole("button", { name: "Check" });
    expect(checkBtn).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "を" }));
    expect(checkBtn).toBeEnabled();
    await user.click(checkBtn);

    expect(screen.getByRole("status")).toHaveTextContent("正解!");
    await user.click(screen.getByRole("button", { name: "Next Question" }));

    // Question 2: wrong answer shows ミス stamp and keeps chosen wrong answer in blank
    expect(screen.getByText("Question 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("た-form")).toBeInTheDocument();
    expect(document.querySelector(".runner-hint ruby rt")).toHaveTextContent(
      "ね",
    );
    const neruOption = screen.getByRole("button", { name: "寝る" });
    expect(
      Array.from(neruOption.querySelectorAll("ruby rt")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["ね"]);
    expect(neruOption.querySelector("ruby")?.firstChild?.textContent).toBe("寝");

    await user.click(neruOption);
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByRole("status")).toHaveTextContent("ミス");
    expect(document.querySelector(".sketch-blank--wrong")).toHaveTextContent(
      /寝\(ね\)る/,
    );
    expect(
      document.querySelector(".sketch-blank--wrong ruby rt"),
    ).toHaveTextContent("ね");

    await user.click(screen.getByRole("button", { name: "View Summary" }));

    // Summary: score & placeholder
    expect(screen.getByText("Your Score:")).toBeInTheDocument();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(
      screen.getByText("Hover or click a stamp to review the question!"),
    ).toBeInTheDocument();

    // Hover previews question 1
    const q1Stamp = screen.getByRole("button", { name: "Question 1: Correct" });
    const q2Stamp = screen.getByRole("button", {
      name: "Question 2: Incorrect",
    });
    await user.hover(q1Stamp);
    expect(screen.getByText("Question 1 of 2")).toBeInTheDocument();
    await user.unhover(q1Stamp);
    expect(
      screen.getByText("Hover or click a stamp to review the question!"),
    ).toBeInTheDocument();

    // Click pins question 2 open
    await user.click(q2Stamp);
    expect(q2Stamp).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Question 2 of 2")).toBeInTheDocument();
    const correction = document.querySelector(".summary-review-card__correction");
    expect(correction).toHaveTextContent(/Correct answer: 寝\(ね\)た/);
    expect(correction?.querySelector("ruby rt")).toHaveTextContent("ね");
    expect(
      document.querySelector(".summary-review-card .sketch-blank--wrong ruby rt"),
    ).toHaveTextContent("ね");
    expect(
      document.querySelector(".summary-review-card__hint ruby rt"),
    ).toHaveTextContent("ね");

    // Hovering q1 does not unpin q2
    await user.hover(q1Stamp);
    expect(screen.getByText("Question 2 of 2")).toBeInTheDocument();

    // Clicking q1 switches pin to q1
    await user.click(q1Stamp);
    expect(q1Stamp).toHaveAttribute("aria-pressed", "true");
    expect(q2Stamp).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Question 1 of 2")).toBeInTheDocument();

    // Return to setup via New Quiz!
    await user.click(screen.getByRole("button", { name: "New Quiz!" }));
    expect(
      await screen.findByRole("button", { name: "Start" }),
    ).toBeInTheDocument();
  });

  it("validates Grammar checkbox, slider bounds, and recovers from metadata errors", async () => {
    const user = userEvent.setup();

    server.use(
      http.get(/\/v1\/meta$/, () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Service Unavailable",
            status: 503,
            detail: "Snapshot warming up",
          },
          { status: 503 },
        ),
      ),
    );

    renderApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Quiz options are still loading on the server. Please try again in a moment.",
    );

    server.resetHandlers();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    const startButton = await screen.findByRole("button", { name: "Start" });

    // Unchecking Grammar disables Start and shows alert
    const grammarCheckbox = screen.getByRole("checkbox", { name: "Grammar" });
    await user.click(grammarCheckbox);
    expect(startButton).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select at least one quiz type to start.",
    );
    await user.click(grammarCheckbox);
    expect(startButton).toBeEnabled();

    // Slider extremes: min=2 disables minus, max=15 disables plus
    const minusBtn = screen.getByRole("button", {
      name: "Decrease quiz length",
    });
    const plusBtn = screen.getByRole("button", {
      name: "Increase quiz length",
    });
    const slider = screen.getByRole("slider", { name: "Quiz Length" });

    expect(slider).toHaveAttribute("aria-valuenow", "2");
    expect(minusBtn).toBeDisabled();
    expect(plusBtn).toBeEnabled();

    for (let i = 2; i < 15; i += 1) {
      await user.click(plusBtn);
    }
    expect(slider).toHaveAttribute("aria-valuenow", "15");
    expect(plusBtn).toBeDisabled();
    expect(minusBtn).toBeEnabled();
  });

  it("renders compound kanji-only furigana in the 5-item mock quiz", async () => {
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("button", { name: "Start" });
    const plusBtn = screen.getByRole("button", {
      name: "Increase quiz length",
    });
    for (let i = 2; i < 5; i += 1) {
      await user.click(plusBtn);
    }
    await user.click(screen.getByRole("button", { name: "Start" }));

    // Advance Q1 -> Q2 -> Q3 -> Q4 -> Q5
    await user.click(screen.getByRole("button", { name: "を" }));
    await user.click(screen.getByRole("button", { name: "Check" }));
    await user.click(screen.getByRole("button", { name: "Next Question" }));

    await user.click(screen.getByRole("button", { name: "寝た" }));
    await user.click(screen.getByRole("button", { name: "Check" }));
    await user.click(screen.getByRole("button", { name: "Next Question" }));

    await user.click(screen.getByRole("button", { name: "じゃありません" }));
    await user.click(screen.getByRole("button", { name: "Check" }));
    await user.click(screen.getByRole("button", { name: "Next Question" }));

    await user.click(screen.getByRole("button", { name: "で" }));
    await user.click(screen.getByRole("button", { name: "Check" }));
    await user.click(screen.getByRole("button", { name: "Next Question" }));

    expect(screen.getByText("Question 5 of 5")).toBeInTheDocument();
    const omoshirokunaiOption = screen.getByRole("button", {
      name: "面白くない",
    });
    expect(
      Array.from(omoshirokunaiOption.querySelectorAll("ruby rt")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["おもしろ"]);
    expect(
      omoshirokunaiOption.querySelector("ruby")?.firstChild?.textContent,
    ).toBe("面白");
  });

  it("falls back to flat readings when backend omits segment arrays", async () => {
    const user = userEvent.setup();
    server.use(
      http.post(/\/v1\/quizzes$/, () =>
        HttpResponse.json({
          id: "quiz_legacy_1",
          dataset_version: "2026-12-01T03:00:00Z_legacy",
          mode: "multiple_choice",
          items: [
            {
              form_id: "v-hou-ga-ii#v1=ta|ii=pred.nonpast.aff.polite",
              seed: 42002,
              segments: [{ text: "____", blank_id: "b1" }, { text: "ほうがいいです" }],
              blanks: [
                {
                  id: "b1",
                  type: "form",
                  answer: "寝た",
                  answer_kana: "ねた",
                  choices: [
                    { surface: "寝た", reading: "ねた" },
                    { surface: "寝る", reading: "ねる" },
                  ],
                  hint: {
                    dictionary_form: "寝る",
                    dictionary_reading: "ねる",
                    target_label: "た-form",
                  },
                },
              ],
            },
          ],
        }),
      ),
    );

    renderApp();
    await user.click(await screen.findByRole("button", { name: "Start" }));

    const neruOption = await screen.findByRole("button", { name: "寝る" });
    expect(neruOption.querySelector("ruby rt")).toHaveTextContent("ねる");
    expect(document.querySelector(".runner-hint ruby rt")).toHaveTextContent(
      "ねる",
    );

    await user.click(neruOption);
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(
      document.querySelector(".sketch-blank--wrong ruby rt"),
    ).toHaveTextContent("ねる");
  });
});
