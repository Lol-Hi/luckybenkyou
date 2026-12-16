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
      name: "Start Quiz",
    });
    expect(screen.getByText(/Dataset 2026-12-01T03:00:00Z_a1b2c3d/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "N5" })).toBeChecked();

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

    await user.click(screen.getByRole("button", { name: "Next Question" }));

    // Question 2: form MC with BlankHint
    expect(screen.getByText("Question 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("た-form")).toBeInTheDocument();
    expect(screen.getByText("ねる")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /寝る/ }));
    expect(screen.getByRole("status")).toHaveTextContent("✕ Incorrect.");
    expect(screen.getByRole("status")).toHaveTextContent("寝た");

    await user.click(screen.getByRole("button", { name: "View Summary" }));

    // Summary
    expect(
      screen.getByRole("heading", { name: "Quiz Complete" }),
    ).toBeInTheDocument();
    const stats = screen.getByLabelText("Quiz score summary");
    expect(within(stats).getByText("1 / 2")).toBeInTheDocument();
    expect(within(stats).getByText("50%")).toBeInTheDocument();

    // Return to Setup
    const header = screen.getByRole("banner");
    await user.click(within(header).getByRole("button", { name: "New Quiz" }));
    expect(
      await screen.findByRole("heading", { name: "Configure Your Quiz" }),
    ).toBeInTheDocument();
  });

  it("supports typed mode with whitespace normalization and kana acceptance", async () => {
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("button", { name: "Start Quiz" });
    await user.click(screen.getByRole("radio", { name: "Typed input" }));
    await user.click(screen.getByRole("button", { name: "Start Quiz" }));

    // Question 1: full-width/trailing space normalized
    const input1 = await screen.findByLabelText("Your answer");
    await user.type(input1, "\u3000を ");
    await user.click(screen.getByRole("button", { name: "Check Answer" }));
    expect(screen.getByRole("status")).toHaveTextContent("✓ Correct!");

    await user.click(screen.getByRole("button", { name: "Next Question" }));

    // Question 2: kana answer accepted for kanji form blank
    const input2 = await screen.findByLabelText("Your answer");
    await user.type(input2, "ねた");
    await user.click(screen.getByRole("button", { name: "Check Answer" }));
    expect(screen.getByRole("status")).toHaveTextContent("✓ Correct!");

    await user.click(screen.getByRole("button", { name: "View Summary" }));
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
    expect(alert).toHaveTextContent("Snapshot warming up");

    server.resetHandlers();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    await screen.findByRole("button", { name: "Start Quiz" });

    // Uncheck both quiz types
    await user.click(screen.getByRole("checkbox", { name: "Particle" }));
    await user.click(screen.getByRole("checkbox", { name: "Conjugated form" }));
    await user.click(screen.getByRole("button", { name: "Start Quiz" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select at least one question type.",
    );
  });
});
