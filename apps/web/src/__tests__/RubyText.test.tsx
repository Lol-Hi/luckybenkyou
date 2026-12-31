import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RubyText } from "../components/RubyText.js";

describe("RubyText", () => {
  it("renders kanji-only ruby annotations and keeps okurigana outside <ruby>", () => {
    const { container } = render(
      <RubyText
        segments={[
          { text: "面白", ruby: "おもしろ" },
          { text: "くない" },
        ]}
        rubyColor="#4dabf7"
      />,
    );

    const rubies = container.querySelectorAll("ruby");
    expect(rubies).toHaveLength(1);
    expect(rubies[0]?.firstChild?.textContent).toBe("面白");
    expect(rubies[0]?.querySelector("rt")).toHaveTextContent("おもしろ");
    expect(rubies[0]?.querySelector("rt")).toHaveStyle({ color: "#4dabf7" });
    expect(container.textContent).toBe("面白(おもしろ)くない");
  });

  it("handles kana prefix and mixed kanji-kana-kanji compounds", () => {
    const prefix = render(
      <RubyText
        segments={[{ text: "お" }, { text: "風呂", ruby: "ふろ" }]}
      />,
    );
    expect(
      Array.from(prefix.container.querySelectorAll("ruby rt")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["ふろ"]);
    expect(prefix.container.textContent).toBe("お風呂(ふろ)");

    const mixed = render(
      <RubyText
        segments={[
          { text: "食", ruby: "た" },
          { text: "べ" },
          { text: "物", ruby: "もの" },
        ]}
      />,
    );
    expect(
      Array.from(mixed.container.querySelectorAll("ruby rt")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["た", "もの"]);
    expect(mixed.container.textContent).toBe("食(た)べ物(もの)");
  });

  it("renders plain text with zero <ruby> or <rt> when pure kana or showFurigana is false", () => {
    const pureKana = render(
      <RubyText segments={[{ text: "じゃありません" }]} />,
    );
    expect(pureKana.container.querySelectorAll("ruby")).toHaveLength(0);
    expect(pureKana.container.textContent).toBe("じゃありません");

    const hidden = render(
      <RubyText
        segments={[
          { text: "面白", ruby: "おもしろ" },
          { text: "くない" },
        ]}
        showFurigana={false}
      />,
    );
    expect(hidden.container.querySelectorAll("ruby rt")).toHaveLength(0);
    expect(hidden.container.textContent).toBe("面白くない");
  });
});
