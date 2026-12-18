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
  it("runs a full multiple-choice quiz from setup to summary", async () => {
    const user = userEvent.setup();
    renderApp();

    // Footer attribution is always present
    expect(
      screen.getByText(
        /Contains data from OpenJLPT \(CC BY-SA 4\.0\), which uses JMdict and KANJIDIC2 \(EDRDG\), Jonathan Waller's JLPT lists, and Tatoeba\./,
      ),
    ).toBeInTheDocument();

    // Setup loads meta
    const startButton = await screen.findByRole("button", {
      name: "Start quiz",
    });
    expect(screen.queryByText(/Dataset /)).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "N5" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Copula/ })).toBeChecked();

    await user.click(startButton);

    // Question 1: particle MC with furigana
    expect(await screen.findByText("Question 1 of 2")).toBeInTheDocument();
    const rubyElements = document.querySelectorAll("ruby rt");
    expect(Array.from(rubyElements).map((el) => el.textContent)).toEqual([
      "みず",
      "の",
    ]);

    await user.click(screen.getByRole("button", { name: "を" }));
    expect(screen.getByRole("status")).toHaveTextContent("✓ Correct!");

    await user.click(screen.getByRole("button", { name: "Next question" }));

    // Question 2: form MC with BlankHint
    expect(screen.getByText("Question 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("た-form")).toBeInTheDocument();
    expect(screen.getByText("ねる")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /寝る/ }));
    expect(screen.getByRole("status")).toHaveTextContent("✕ Incorrect.");
    expect(screen.getByRole("status")).toHaveTextContent("寝た");

    await user.click(screen.getByRole("button", { name: "View summary" }));

    // Summary
    expect(
      screen.getByRole("heading", { name: "Quiz complete" }),
    ).toBeInTheDocument();
    const stats = screen.getByLabelText("Quiz score summary");
    expect(within(stats).getByText("1 / 2")).toBeInTheDocument();
    expect(within(stats).getByText("50%")).toBeInTheDocument();

    // Return to Setup
    const header = screen.getByRole("banner");
    await user.click(within(header).getByRole("button", { name: "New quiz" }));
    expect(
      await screen.findByRole("heading", { name: "Set up your quiz" }),
    ).toBeInTheDocument();
  });

  it("supports typed mode with whitespace normalization and kana acceptance", async () => {
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("button", { name: "Start quiz" });
    await user.click(screen.getByRole("radio", { name: "Type your answer" }));
    await user.click(screen.getByRole("button", { name: "Start quiz" }));

    // Question 1: full-width/trailing space normalized
    const input1 = await screen.findByLabelText("Your answer");
    await user.type(input1, "\u3000を ");
    await user.click(screen.getByRole("button", { name: "Check answer" }));
    expect(screen.getByRole("status")).toHaveTextContent("✓ Correct!");

    await user.click(screen.getByRole("button", { name: "Next question" }));

    // Question 2: kana answer accepted for kanji form blank
    const input2 = await screen.findByLabelText("Your answer");
    await user.type(input2, "ねた");
    await user.click(screen.getByRole("button", { name: "Check answer" }));
    expect(screen.getByRole("status")).toHaveTextContent("✓ Correct!");

    await user.click(screen.getByRole("button", { name: "View summary" }));
    const stats = screen.getByLabelText("Quiz score summary");
    expect(within(stats).getByText("2 / 2")).toBeInTheDocument();
    expect(within(stats).getByText("100%")).toBeInTheDocument();
  });

  it("validates quiz type selection and recovers from metadata errors", async () => {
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

    await screen.findByRole("button", { name: "Start quiz" });

    // Clear all topics and verify unified topic validation
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await user.click(screen.getByRole("button", { name: "Start quiz" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select at least one topic to start.",
    );
    await user.click(screen.getByRole("button", { name: "Select all" }));

    // Uncheck both quiz types
    await user.click(screen.getByRole("checkbox", { name: "Particle" }));
    await user.click(screen.getByRole("checkbox", { name: "Conjugated form" }));
    await user.click(screen.getByRole("button", { name: "Start quiz" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select at least one question type to start.",
    );
  });

  it("preserves raw count text and shows root-cause inline validation errors", async () => {
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("button", { name: "Start quiz" });
    const countField = screen.getByLabelText("Number of questions");

    await user.clear(countField);
    await user.click(screen.getByRole("button", { name: "Start quiz" }));
    expect(countField).toHaveAttribute("aria-invalid", "true");
    expect(countField).toHaveAccessibleDescription(
      /Enter how many questions you want \(1 to 20\)\./,
    );

    await user.type(countField, "1.5");
    await user.click(screen.getByRole("button", { name: "Start quiz" }));
    expect(countField).toHaveValue("1.5");
    expect(countField).toHaveAccessibleDescription(
      /Enter a whole number of questions, like 5\./,
    );

    await user.clear(countField);
    await user.type(countField, "abc");
    await user.click(screen.getByRole("button", { name: "Start quiz" }));
    expect(countField).toHaveAccessibleDescription(
      /Enter a whole number using digits only, like 5\./,
    );

    await user.clear(countField);
    await user.type(countField, "25");
    await user.click(screen.getByRole("button", { name: "Start quiz" }));
    expect(countField).toHaveAccessibleDescription(
      /Choose between 1 and 20 questions\./,
    );
  });
});
