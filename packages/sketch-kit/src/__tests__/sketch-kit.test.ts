import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  APP_LOGO_HORIZONTAL_ASSET,
  APP_LOGO_STACKED_ASSET,
  buildRoundedRectSvgPath,
  CLOVER_SPRITE_ASSET,
  CORRECT_STAMP_IDLE_ASSET,
  CORRECT_STAMP_SELECTED_ASSET,
  generateSketchChevron,
  generateSketchEllipse,
  generateSketchLeftArrow,
  generateSketchLine,
  generateSketchRect,
  generateSketchStepGlyph,
  generateSketchUnderline,
  generateSketchX,
  hashSeed,
  resolveButtonPreset,
  resolveCheckboxPreset,
  resolveDropdownPreset,
  resolveIconButtonPreset,
  resolveProgressBarPreset,
  resolveQuestionBlankPreset,
  resolveQuestionOptionPreset,
  resolveSwitchPreset,
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  WRONG_STAMP_IDLE_ASSET,
  WRONG_STAMP_SELECTED_ASSET,
} from "../index.js";

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

describe("runtime isolation", () => {
  it("runs in pure Node without DOM or React Native globals", () => {
    expect("document" in globalThis).toBe(false);
    expect("window" in globalThis).toBe(false);
  });

  it("contains zero DOM or React Native imports in source files", () => {
    const srcDir = path.join(PACKAGE_ROOT, "src");
    const files = fs
      .readdirSync(srcDir)
      .filter((name) => name.endsWith(".ts"));

    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const file of files) {
      const content = fs.readFileSync(path.join(srcDir, file), "utf8");
      expect(content).not.toMatch(
        /(?:from|import|require)\s*\(?\s*["'](?:react-native|react-dom)/,
      );
      expect(content).not.toMatch(/\b(?:document|window)\b/);
    }
  });
});

describe("tokens and deterministic seeds", () => {
  it("exports locked Open Color palette and typography tokens", () => {
    expect(SKETCH_COLORS.paperBg).toBe("#fff9db");
    expect(SKETCH_COLORS.ruledLine).toBe("#3bc9db");
    expect(SKETCH_COLORS.greenStroke).toBe("#2f9e44");
    expect(SKETCH_COLORS.blueStroke).toBe("#1971c2");
    expect(SKETCH_COLORS.purpleStroke).toBe("#6741d9");
    expect(SKETCH_COLORS.redStroke).toBe("#e03131");
    expect(SKETCH_COLORS.ink).toBe("#1e1e1e");
    expect(SKETCH_COLORS.disabledStroke).toBe("#ced4da");
    expect(SKETCH_COLORS.disabledText).toBe("#868e96");

    expect(SKETCH_TYPOGRAPHY.ruledLinePitchWeb).toBe(32);
    expect(SKETCH_TYPOGRAPHY.ruledLinePitchMobile).toBe(28);
    expect(SKETCH_TYPOGRAPHY.questionLineSpan).toBe(2);
    expect(SKETCH_STROKE.defaultRoughness).toBe(2);
    expect(SKETCH_STROKE.fineRoughness).toBe(1);
  });

  it("hashes keys deterministically into positive integers", () => {
    const seedA = hashSeed("option-1");
    const seedB = hashSeed("option-1");
    const seedC = hashSeed("option-2");

    expect(seedA).toBe(seedB);
    expect(seedA).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(seedA)).toBe(true);
    expect(seedC).not.toBe(seedA);
    expect(hashSeed("")).toBeGreaterThanOrEqual(1);
  });
});

describe("deterministic roughjs geometry generators", () => {
  it("produces identical paths for identical seeds and varies across seeds", () => {
    const rectA = generateSketchRect({
      width: 174,
      height: 46,
      stroke: SKETCH_COLORS.greenStroke,
      fill: SKETCH_COLORS.greenFillLight,
      fillStyle: "hachure",
      seed: SKETCH_SEEDS.primaryButton,
      rounded: true,
    });
    const rectB = generateSketchRect({
      width: 174,
      height: 46,
      stroke: SKETCH_COLORS.greenStroke,
      fill: SKETCH_COLORS.greenFillLight,
      fillStyle: "hachure",
      seed: SKETCH_SEEDS.primaryButton,
      rounded: true,
    });
    const rectC = generateSketchRect({
      width: 174,
      height: 46,
      stroke: SKETCH_COLORS.greenStroke,
      fill: SKETCH_COLORS.greenFillLight,
      fillStyle: "hachure",
      seed: SKETCH_SEEDS.primaryButton + 1,
      rounded: true,
    });

    expect(rectA.length).toBeGreaterThanOrEqual(2);
    expect(rectA).toEqual(rectB);
    expect(rectC).not.toEqual(rectA);
  });

  it("omits fill paths when fillStyle is none or fill is transparent", () => {
    const hollow = generateSketchRect({
      width: 160,
      height: 44,
      stroke: SKETCH_COLORS.blueStroke,
      fill: SKETCH_COLORS.transparent,
      fillStyle: "none",
      seed: SKETCH_SEEDS.secondaryButton,
      rounded: true,
    });
    expect(hollow).toHaveLength(1);
    expect(hollow[0]?.fill).toBe("none");
  });

  it("guards non-positive dimensions by returning empty arrays", () => {
    expect(
      generateSketchRect({
        width: 0,
        height: 40,
        stroke: SKETCH_COLORS.ink,
        seed: 1,
      }),
    ).toEqual([]);
    expect(
      generateSketchEllipse({
        cx: 10,
        cy: 10,
        width: 20,
        height: -5,
        stroke: SKETCH_COLORS.ink,
        seed: 1,
      }),
    ).toEqual([]);
    expect(
      generateSketchUnderline({
        width: 0,
        count: 1,
        stroke: SKETCH_COLORS.blueStroke,
        seed: 1,
      }),
    ).toEqual([]);
    expect(
      generateSketchX({
        width: 0,
        height: 12,
        stroke: SKETCH_COLORS.redStroke,
        seed: 1,
      }),
    ).toEqual([]);
  });

  it("generates deterministic ellipses, lines, underlines, and icon glyphs", () => {
    expect(
      generateSketchEllipse({
        cx: 20,
        cy: 20,
        width: 18,
        height: 18,
        stroke: SKETCH_COLORS.purpleStroke,
        fill: SKETCH_COLORS.purpleStroke,
        fillStyle: "solid",
        seed: SKETCH_SEEDS.sliderThumb,
      }),
    ).toEqual(
      generateSketchEllipse({
        cx: 20,
        cy: 20,
        width: 18,
        height: 18,
        stroke: SKETCH_COLORS.purpleStroke,
        fill: SKETCH_COLORS.purpleStroke,
        fillStyle: "solid",
        seed: SKETCH_SEEDS.sliderThumb,
      }),
    );

    expect(
      generateSketchLine({
        x1: 0,
        y1: 0,
        x2: 100,
        y2: 0,
        stroke: SKETCH_COLORS.purpleTrack,
        seed: SKETCH_SEEDS.sliderTrack,
      }),
    ).toHaveLength(1);

    expect(
      generateSketchUnderline({
        width: 80,
        count: 1,
        stroke: SKETCH_COLORS.blueStroke,
        seed: SKETCH_SEEDS.questionOption,
      }),
    ).toHaveLength(1);
    expect(
      generateSketchUnderline({
        width: 80,
        count: 2,
        stroke: SKETCH_COLORS.blueStroke,
        seed: SKETCH_SEEDS.questionOption,
      }),
    ).toHaveLength(2);

    expect(
      generateSketchX({
        width: 24,
        height: 24,
        stroke: SKETCH_COLORS.redStroke,
        seed: SKETCH_SEEDS.closeButton,
      }),
    ).toHaveLength(2);
    expect(
      generateSketchLeftArrow({
        width: 24,
        height: 18,
        stroke: SKETCH_COLORS.purpleTrack,
        seed: SKETCH_SEEDS.backButton,
      }),
    ).toHaveLength(3);
    expect(
      generateSketchChevron({
        width: 18,
        height: 10,
        direction: "down",
        stroke: SKETCH_COLORS.purpleStroke,
        seed: SKETCH_SEEDS.dropdown,
      }),
    ).toHaveLength(2);
    expect(
      generateSketchStepGlyph({
        width: 14,
        height: 14,
        symbol: "minus",
        stroke: SKETCH_COLORS.purpleStroke,
        seed: SKETCH_SEEDS.sliderStep,
      }),
    ).toHaveLength(1);
    expect(
      generateSketchStepGlyph({
        width: 14,
        height: 14,
        symbol: "plus",
        stroke: SKETCH_COLORS.purpleStroke,
        seed: SKETCH_SEEDS.sliderStep,
      }),
    ).toHaveLength(2);

    expect(buildRoundedRectSvgPath(0, 0, 100, 40)).toContain("Q 100 0");
    expect(buildRoundedRectSvgPath(0, 0, 100, 40, 0)).not.toContain("Q");
  });
});

describe("component presets", () => {
  it("resolves rounded and sharp button variants with state progression", () => {
    expect(resolveButtonPreset("primary", "idle")).toMatchObject({
      stroke: SKETCH_COLORS.greenStroke,
      fillStyle: "hachure",
      rounded: true,
    });
    expect(resolveButtonPreset("primary", "hover").fillStyle).toBe("cross-hatch");
    expect(resolveButtonPreset("primary", "selected").fillStyle).toBe("solid");
    expect(resolveButtonPreset("primary", "disabled").textColor).toBe(
      SKETCH_COLORS.disabledText,
    );

    expect(resolveButtonPreset("secondary", "idle").fillStyle).toBe("none");
    expect(resolveButtonPreset("secondary", "hover").fillStyle).toBe("cross-hatch");
    expect(resolveButtonPreset("accent", "idle").rounded).toBe(false);
    expect(resolveButtonPreset("start", "idle").stroke).toBe(
      SKETCH_COLORS.greenStartStroke,
    );
  });

  it("resolves sharp icon buttons, checkbox, dropdown, switch, blank, option, and progress bar", () => {
    expect(resolveIconButtonPreset("close", "selected")).toMatchObject({
      rounded: false,
      fillStyle: "solid",
      iconColor: SKETCH_COLORS.white,
    });
    expect(resolveIconButtonPreset("back", "idle").rounded).toBe(false);
    expect(resolveIconButtonPreset("settings", "disabled").iconColor).toBe(
      SKETCH_COLORS.disabledText,
    );

    expect(resolveCheckboxPreset("selected")).toMatchObject({
      showCross: true,
      crossStroke: SKETCH_COLORS.redStroke,
      crossRoughness: 1,
      rounded: true,
    });
    expect(resolveDropdownPreset("open")).toMatchObject({
      chevronButtonFillStyle: "solid",
      chevronColor: SKETCH_COLORS.white,
      rounded: false,
    });
    expect(resolveSwitchPreset("active")).toMatchObject({
      thumbPosition: "right",
      thumbFill: SKETCH_COLORS.purpleTrack,
    });
    expect(resolveQuestionBlankPreset("wrong").underlineColor).toBe(
      SKETCH_COLORS.redStroke,
    );
    expect(resolveQuestionOptionPreset("idle").underlineCount).toBe(0);
    expect(resolveQuestionOptionPreset("hover").underlineCount).toBe(1);
    expect(resolveQuestionOptionPreset("selected").underlineCount).toBe(2);
    expect(resolveQuestionOptionPreset("correct").underlineCount).toBe(2);
    expect(resolveQuestionOptionPreset("wrong").underlineCount).toBe(2);
    expect(resolveQuestionOptionPreset("correctHighlighted").underlineCount).toBe(0);
    expect(resolveProgressBarPreset()).toMatchObject({
      trackStroke: SKETCH_COLORS.ink,
      fillColor: SKETCH_COLORS.blueFillLight,
      fillStyle: "cross-hatch",
    });
  });
});

describe("static SVG and font assets", () => {
  it("exports valid vector assets matching committed SVG and font files", () => {
    const assets = [
      APP_LOGO_STACKED_ASSET,
      APP_LOGO_HORIZONTAL_ASSET,
      CLOVER_SPRITE_ASSET,
      CORRECT_STAMP_IDLE_ASSET,
      CORRECT_STAMP_SELECTED_ASSET,
      WRONG_STAMP_IDLE_ASSET,
      WRONG_STAMP_SELECTED_ASSET,
    ];

    for (const asset of assets) {
      expect(asset.viewBox).toMatch(/^0 0 \d+(\.\d+)? \d+(\.\d+)?$/);
      expect(asset.width).toBeGreaterThan(0);
      expect(asset.height).toBeGreaterThan(0);
      expect(asset.paths.length).toBeGreaterThan(0);
      for (const p of asset.paths) {
        expect(p.d.length).toBeGreaterThan(0);
      }
    }

    const stampAssets = [
      CORRECT_STAMP_IDLE_ASSET,
      CORRECT_STAMP_SELECTED_ASSET,
      WRONG_STAMP_IDLE_ASSET,
      WRONG_STAMP_SELECTED_ASSET,
    ];
    for (const stamp of stampAssets) {
      expect(stamp.viewBox).toBe(CORRECT_STAMP_IDLE_ASSET.viewBox);
      expect(stamp.width).toBe(CORRECT_STAMP_IDLE_ASSET.width);
      expect(stamp.height).toBe(CORRECT_STAMP_IDLE_ASSET.height);
    }

    const expectedSvgs = [
      "app-logo-stacked.svg",
      "app-logo-horizontal.svg",
      "clover-sprite.svg",
      "correct-stamp-idle.svg",
      "correct-stamp-selected.svg",
      "wrong-stamp-idle.svg",
      "wrong-stamp-selected.svg",
    ];
    const svgDir = path.join(PACKAGE_ROOT, "assets/svg");
    expect(fs.readdirSync(svgDir).filter((f) => f.endsWith(".svg")).sort()).toEqual(
      [...expectedSvgs].sort(),
    );
    for (const svgName of expectedSvgs) {
      const svgPath = path.join(svgDir, svgName);
      expect(fs.existsSync(svgPath)).toBe(true);
      const content = fs.readFileSync(svgPath, "utf8");
      expect(content).toContain("<svg");
      if (svgName.includes("stamp")) {
        expect(content).toContain(`viewBox="${CORRECT_STAMP_IDLE_ASSET.viewBox}"`);
        expect(content).toContain(`width="${CORRECT_STAMP_IDLE_ASSET.width}"`);
        expect(content).toContain(`height="${CORRECT_STAMP_IDLE_ASSET.height}"`);
      }
    }

    for (const fontFile of [
      "Excalifont-Regular.woff2",
      "Excalifont-Regular.ttf",
      "OFL.txt",
    ]) {
      expect(fs.existsSync(path.join(PACKAGE_ROOT, "assets/fonts", fontFile))).toBe(
        true,
      );
    }
  });
});
