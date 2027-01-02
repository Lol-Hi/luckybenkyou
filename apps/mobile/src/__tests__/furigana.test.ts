import type { Segment } from "@luckybenkyou/api-client";
import { describe, expect, it } from "vitest";
import {
  buildFuriganaTokens,
  buildRubyDisplayLayout,
  formatFuriganaAccessibilityLabel,
  resolveBlankDisplay,
} from "../lib/furigana";

const SAMPLE_SEGMENTS: readonly Segment[] = [
  { text: "水", ruby: "みず" },
  { text: "____", blank_id: "b1" },
  { text: "飲", ruby: "の" },
  { text: "みました" },
];

function expectDefined<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${label} to be defined`);
  }
  return value;
}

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
    });

    expect(tokens.every((token) => token.kind !== "ruby")).toBe(true);
    expect(tokens).toEqual([
      { kind: "text", key: "char-0-0-水", text: "水" },
      {
        kind: "blank",
        key: "blank-b1-1",
        blankId: "b1",
        text: "____",
        state: "empty",
      },
      { kind: "text", key: "char-2-0-飲", text: "飲" },
      { kind: "text", key: "char-3-0-み", text: "み" },
      { kind: "text", key: "char-3-1-ま", text: "ま" },
      { kind: "text", key: "char-3-2-し", text: "し" },
      { kind: "text", key: "char-3-3-た", text: "た" },
    ]);
  });

  it("resolves filled blanks and formats accessibility labels", () => {
    const blankSegment = expectDefined(
      SAMPLE_SEGMENTS[1],
      "SAMPLE_SEGMENTS[1]",
    );
    const filled = {
      b1: { text: "を", state: "correct" as const },
    };

    expect(resolveBlankDisplay(blankSegment)).toEqual({
      text: "____",
      state: "empty",
    });
    expect(resolveBlankDisplay(blankSegment, filled)).toEqual({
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

  it("forwards segments through resolveBlankDisplay and buildFuriganaTokens", () => {
    const blankSegment = expectDefined(
      SAMPLE_SEGMENTS[1],
      "SAMPLE_SEGMENTS[1]",
    );
    const segments = [
      { text: "面白", ruby: "おもしろ" },
      { text: "くない" },
    ];
    const filled = {
      b1: {
        text: "面白くない",
        reading: "おもしろくない",
        segments,
        state: "incorrect" as const,
      },
    };

    expect(resolveBlankDisplay(blankSegment, filled)).toEqual({
      text: "面白くない",
      reading: "おもしろくない",
      segments,
      state: "incorrect",
    });

    const tokens = buildFuriganaTokens([blankSegment], { filledBlanks: filled });
    expect(tokens).toEqual([
      {
        kind: "blank",
        key: "blank-b1-0",
        blankId: "b1",
        text: "面白くない",
        reading: "おもしろくない",
        segments,
        state: "incorrect",
      },
    ]);
  });

  it.each([
    {
      name: "okurigana verb",
      segments: [{ text: "寝", ruby: "ね" }, { text: "た" }],
      showFurigana: true,
      hasRuby: true,
      runs: [
        { key: "run-0-寝", text: "寝", ruby: "ね" },
        { key: "run-1-た", text: "た" },
      ],
      label: "寝た",
    },
    {
      name: "compound adjective",
      segments: [{ text: "面白", ruby: "おもしろ" }, { text: "くない" }],
      showFurigana: true,
      hasRuby: true,
      runs: [
        { key: "run-0-面白", text: "面白", ruby: "おもしろ" },
        { key: "run-1-くない", text: "くない" },
      ],
      label: "面白くない",
    },
    {
      name: "kana prefix",
      segments: [{ text: "お" }, { text: "風呂", ruby: "ふろ" }],
      showFurigana: true,
      hasRuby: true,
      runs: [
        { key: "run-0-お", text: "お" },
        { key: "run-1-風呂", text: "風呂", ruby: "ふろ" },
      ],
      label: "お風呂",
    },
    {
      name: "mixed compound",
      segments: [
        { text: "食", ruby: "た" },
        { text: "べ" },
        { text: "物", ruby: "もの" },
      ],
      showFurigana: true,
      hasRuby: true,
      runs: [
        { key: "run-0-食", text: "食", ruby: "た" },
        { key: "run-1-べ", text: "べ" },
        { key: "run-2-物", text: "物", ruby: "もの" },
      ],
      label: "食べ物",
    },
    {
      name: "pure kana",
      segments: [{ text: "じゃありません" }],
      showFurigana: true,
      hasRuby: false,
      runs: [{ key: "run-0-じゃありません", text: "じゃありません" }],
      label: "じゃありません",
    },
    {
      name: "suppresses ruby when showFurigana is false",
      segments: [{ text: "面白", ruby: "おもしろ" }, { text: "くない" }],
      showFurigana: false,
      hasRuby: false,
      runs: [
        { key: "run-0-面白", text: "面白" },
        { key: "run-1-くない", text: "くない" },
      ],
      label: "面白くない",
    },
  ])("buildRubyDisplayLayout: $name", ({ segments, showFurigana, hasRuby, runs, label }) => {
    expect(buildRubyDisplayLayout(segments, showFurigana)).toEqual({
      runs,
      hasRuby,
      accessibilityLabel: label,
    });
  });
});
