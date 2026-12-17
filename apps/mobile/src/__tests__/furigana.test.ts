import type { Segment } from "@luckybenkyou/api-client";
import { describe, expect, it } from "vitest";
import {
  buildFuriganaTokens,
  formatFuriganaAccessibilityLabel,
  resolveBlankDisplay,
} from "../components/FuriganaSentence";

const SAMPLE_SEGMENTS: readonly Segment[] = [
  { text: "水", ruby: "みず" },
  { text: "____", blank_id: "b1" },
  { text: "飲", ruby: "の" },
  { text: "みました" },
];

describe("FuriganaSentence helpers", () => {
  it("builds ruby, blank, and character-split plain text tokens when furigana is enabled", () => {
    const tokens = buildFuriganaTokens(SAMPLE_SEGMENTS, { showFurigana: true });

    expect(tokens).toEqual([
      { kind: "ruby", key: "ruby-0-水", text: "水", ruby: "みず" },
      {
        kind: "blank",
        key: "blank-b1-1",
        blankId: "b1",
        text: "____",
        state: "empty",
      },
      { kind: "ruby", key: "ruby-2-飲", text: "飲", ruby: "の" },
      { kind: "text", key: "char-3-0-み", text: "み" },
      { kind: "text", key: "char-3-1-ま", text: "ま" },
      { kind: "text", key: "char-3-2-し", text: "し" },
      { kind: "text", key: "char-3-3-た", text: "た" },
    ]);
  });

  it("suppresses ruby readings when showFurigana is false", () => {
    const tokens = buildFuriganaTokens(SAMPLE_SEGMENTS, {
      showFurigana: false,
      splitPlainText: false,
    });

    expect(tokens.every((token) => token.kind !== "ruby")).toBe(true);
    expect(tokens).toEqual([
      { kind: "text", key: "text-0-水", text: "水" },
      {
        kind: "blank",
        key: "blank-b1-1",
        blankId: "b1",
        text: "____",
        state: "empty",
      },
      { kind: "text", key: "text-2-飲", text: "飲" },
      { kind: "text", key: "text-3-みました", text: "みました" },
    ]);
  });

  it("resolves filled blanks and formats accessibility labels", () => {
    const filled = {
      b1: { text: "を", state: "correct" as const },
    };

    expect(resolveBlankDisplay(SAMPLE_SEGMENTS[1]!)).toEqual({
      text: "____",
      state: "empty",
    });
    expect(resolveBlankDisplay(SAMPLE_SEGMENTS[1]!, filled)).toEqual({
      text: "を",
      state: "correct",
    });

    expect(formatFuriganaAccessibilityLabel(SAMPLE_SEGMENTS)).toBe(
      "水blank飲みました",
    );
    expect(formatFuriganaAccessibilityLabel(SAMPLE_SEGMENTS, filled)).toBe(
      "水を飲みました",
    );
  });
});
