import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core.js";
import type { SketchFillStyle } from "./presets.js";
import { SKETCH_COLORS, SKETCH_STROKE } from "./tokens.js";

/** Platform-agnostic SVG path primitive produced by roughjs. */
export interface SketchPath {
  readonly d: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly fill: string;
  readonly strokeLinecap?: "round" | "butt" | "square";
  readonly strokeLinejoin?: "round" | "miter" | "bevel";
}

/** Options for generating a sketchy rectangle (sharp or rounded). */
export interface SketchRectOptions {
  readonly width: number;
  readonly height: number;
  readonly x?: number;
  readonly y?: number;
  readonly stroke: string;
  readonly fill?: string;
  readonly fillStyle?: SketchFillStyle;
  readonly strokeWidth?: number;
  readonly roughness?: number;
  readonly seed: number;
  readonly rounded?: boolean;
  readonly cornerRadius?: number;
  readonly hachureGap?: number;
  readonly fillWeight?: number;
}

/** Options for generating a sketchy ellipse. */
export interface SketchEllipseOptions {
  readonly cx: number;
  readonly cy: number;
  readonly width: number;
  readonly height: number;
  readonly stroke: string;
  readonly fill?: string;
  readonly fillStyle?: SketchFillStyle;
  readonly strokeWidth?: number;
  readonly roughness?: number;
  readonly seed: number;
  readonly hachureGap?: number;
  readonly fillWeight?: number;
}

/** Options for generating a sketchy line segment. */
export interface SketchLineOptions {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly stroke: string;
  readonly strokeWidth?: number;
  readonly roughness?: number;
  readonly seed: number;
}

/** Options for generating single or double horizontal sketchy underlines. */
export interface SketchUnderlineOptions {
  readonly width: number;
  readonly x?: number;
  readonly y?: number;
  readonly count: 1 | 2;
  readonly stroke: string;
  readonly strokeWidth?: number;
  readonly roughness?: number;
  readonly seed: number;
  readonly gap?: number;
}

/** Options for generating a two-stroke sketchy X inside a bounding box. */
export interface SketchBoxGlyphOptions {
  readonly width: number;
  readonly height: number;
  readonly x?: number;
  readonly y?: number;
  readonly stroke: string;
  readonly strokeWidth?: number;
  readonly roughness?: number;
  readonly seed: number;
}

/** Options for generating a sketchy dropdown chevron (`up` or `down`). */
export interface SketchChevronOptions extends SketchBoxGlyphOptions {
  readonly direction: "up" | "down";
}

/** Options for generating a sketchy slider step glyph (`minus` or `plus`). */
export interface SketchStepGlyphOptions extends SketchBoxGlyphOptions {
  readonly symbol: "minus" | "plus";
}

const sharedGenerator = rough.generator();

function buildFillOptions(
  stroke: string,
  fill: string | undefined,
  fillStyle: SketchFillStyle | undefined,
  strokeWidth: number,
  roughness: number,
  seed: number,
  hachureGap?: number,
  fillWeight?: number,
): Options {
  const hasFill =
    fill !== undefined &&
    fill !== SKETCH_COLORS.transparent &&
    fill !== "none" &&
    fillStyle !== "none";

  const options: Options = {
    stroke,
    strokeWidth,
    roughness,
    seed,
  };

  if (hasFill) {
    options.fill = fill;
    options.fillStyle = fillStyle ?? "hachure";
    options.hachureGap = hachureGap ?? 6;
    options.fillWeight = fillWeight ?? Math.max(1, strokeWidth * 0.6);
  }

  return options;
}

function normalizeDrawablePaths(drawable: Drawable): readonly SketchPath[] {
  const paths = sharedGenerator.toPaths(drawable);
  return paths
    .filter((item) => item.d.length > 0)
    .map((item) => ({
      d: item.d,
      stroke:
        item.stroke === undefined ||
        item.stroke === "transparent" ||
        item.stroke === ""
          ? "none"
          : item.stroke,
      strokeWidth: item.strokeWidth,
      fill:
        item.fill === undefined ||
        item.fill === "transparent" ||
        item.fill === ""
          ? "none"
          : item.fill,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }));
}

/**
 * Builds an Excalidraw-style rounded rectangle SVG path string using quadratic curves.
 *
 * @param x - Left coordinate.
 * @param y - Top coordinate.
 * @param width - Rectangle width.
 * @param height - Rectangle height.
 * @param radius - Optional explicit corner radius.
 * @returns SVG path data string.
 */
export function buildRoundedRectSvgPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius?: number,
): string {
  const maxRadius = Math.min(width, height) / 2;
  const computed =
    radius ??
    Math.min(
      Math.min(width, height) * SKETCH_STROKE.roundedCornerRatio,
      SKETCH_STROKE.roundedCornerMax,
    );
  const r = Math.max(0, Math.min(computed, maxRadius));

  if (r === 0) {
    return `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + height} L ${x} ${y + height} Z`;
  }

  return [
    `M ${x + r} ${y}`,
    `L ${x + width - r} ${y}`,
    `Q ${x + width} ${y} ${x + width} ${y + r}`,
    `L ${x + width} ${y + height - r}`,
    `Q ${x + width} ${y + height} ${x + width - r} ${y + height}`,
    `L ${x + r} ${y + height}`,
    `Q ${x} ${y + height} ${x} ${y + height - r}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    "Z",
  ].join(" ");
}

/**
 * Generates deterministic sketchy SVG paths for a sharp or rounded rectangle.
 *
 * @param options - Geometry, colors, fill style, and seed options.
 * @returns Array of SVG paths ready for inline `<svg>` or `react-native-svg`.
 */
export function generateSketchRect(
  options: SketchRectOptions,
): readonly SketchPath[] {
  if (options.width <= 0 || options.height <= 0) {
    return [];
  }

  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const strokeWidth = options.strokeWidth ?? SKETCH_STROKE.defaultStrokeWidth;
  const roughness = options.roughness ?? SKETCH_STROKE.defaultRoughness;
  const roughOptions = buildFillOptions(
    options.stroke,
    options.fill,
    options.fillStyle,
    strokeWidth,
    roughness,
    options.seed,
    options.hachureGap,
    options.fillWeight,
  );

  const drawable = options.rounded
    ? sharedGenerator.path(
        buildRoundedRectSvgPath(
          x,
          y,
          options.width,
          options.height,
          options.cornerRadius,
        ),
        roughOptions,
      )
    : sharedGenerator.rectangle(
        x,
        y,
        options.width,
        options.height,
        roughOptions,
      );

  return normalizeDrawablePaths(drawable);
}

/**
 * Generates deterministic sketchy SVG paths for an ellipse centered at `(cx, cy)`.
 *
 * @param options - Center, dimensions, colors, fill style, and seed options.
 * @returns Array of SVG paths.
 */
export function generateSketchEllipse(
  options: SketchEllipseOptions,
): readonly SketchPath[] {
  if (options.width <= 0 || options.height <= 0) {
    return [];
  }

  const strokeWidth = options.strokeWidth ?? SKETCH_STROKE.defaultStrokeWidth;
  const roughness = options.roughness ?? SKETCH_STROKE.defaultRoughness;
  const roughOptions = buildFillOptions(
    options.stroke,
    options.fill,
    options.fillStyle,
    strokeWidth,
    roughness,
    options.seed,
    options.hachureGap,
    options.fillWeight,
  );

  const drawable = sharedGenerator.ellipse(
    options.cx,
    options.cy,
    options.width,
    options.height,
    roughOptions,
  );

  return normalizeDrawablePaths(drawable);
}

/**
 * Generates deterministic sketchy SVG paths for a single line segment.
 *
 * @param options - Line endpoints, stroke, and seed options.
 * @returns Array of SVG paths.
 */
export function generateSketchLine(
  options: SketchLineOptions,
): readonly SketchPath[] {
  const strokeWidth = options.strokeWidth ?? SKETCH_STROKE.defaultStrokeWidth;
  const roughness = options.roughness ?? SKETCH_STROKE.defaultRoughness;

  const drawable = sharedGenerator.line(
    options.x1,
    options.y1,
    options.x2,
    options.y2,
    {
      stroke: options.stroke,
      strokeWidth,
      roughness,
      seed: options.seed,
    },
  );

  return normalizeDrawablePaths(drawable);
}

/**
 * Generates 1 or 2 horizontal sketchy underlines for blanks and multiple-choice options.
 *
 * @param options - Width, line count (`1` or `2`), color, and seed options.
 * @returns Combined array of sketchy underline paths.
 */
export function generateSketchUnderline(
  options: SketchUnderlineOptions,
): readonly SketchPath[] {
  if (options.width <= 0) {
    return [];
  }

  const x = options.x ?? 0;
  const y = options.y ?? 2;
  const gap = options.gap ?? 4;
  const first = generateSketchLine({
    x1: x,
    y1: y,
    x2: x + options.width,
    y2: y,
    stroke: options.stroke,
    strokeWidth: options.strokeWidth,
    roughness: options.roughness,
    seed: options.seed,
  });

  if (options.count === 1) {
    return first;
  }

  const second = generateSketchLine({
    x1: x,
    y1: y + gap,
    x2: x + options.width,
    y2: y + gap,
    stroke: options.stroke,
    strokeWidth: options.strokeWidth,
    roughness: options.roughness,
    seed: options.seed + 1,
  });

  return [...first, ...second];
}

/**
 * Generates a two-stroke sketchy `X` glyph inside the given box.
 *
 * @param options - Box dimensions, stroke, roughness, and seed options.
 * @returns Array of SVG paths forming the `X`.
 */
export function generateSketchX(
  options: SketchBoxGlyphOptions,
): readonly SketchPath[] {
  if (options.width <= 0 || options.height <= 0) {
    return [];
  }

  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const strokeWidth = options.strokeWidth ?? SKETCH_STROKE.defaultStrokeWidth;
  const roughness = options.roughness ?? SKETCH_STROKE.defaultRoughness;

  const diagA = generateSketchLine({
    x1: x,
    y1: y,
    x2: x + options.width,
    y2: y + options.height,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed,
  });
  const diagB = generateSketchLine({
    x1: x + options.width,
    y1: y,
    x2: x,
    y2: y + options.height,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed + 1,
  });

  return [...diagA, ...diagB];
}

/**
 * Generates a left-pointing sketchy arrow (`←`) inside the given box.
 *
 * @param options - Box dimensions, stroke, roughness, and seed options.
 * @returns Array of SVG paths forming the shaft and arrowhead.
 */
export function generateSketchLeftArrow(
  options: SketchBoxGlyphOptions,
): readonly SketchPath[] {
  if (options.width <= 0 || options.height <= 0) {
    return [];
  }

  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const midY = y + options.height / 2;
  const headWidth = Math.min(options.width * 0.38, options.height * 0.45);
  const strokeWidth = options.strokeWidth ?? SKETCH_STROKE.defaultStrokeWidth;
  const roughness = options.roughness ?? SKETCH_STROKE.defaultRoughness;

  const shaft = generateSketchLine({
    x1: x + options.width,
    y1: midY,
    x2: x,
    y2: midY,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed,
  });
  const topWing = generateSketchLine({
    x1: x + headWidth,
    y1: midY - headWidth,
    x2: x,
    y2: midY,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed + 1,
  });
  const bottomWing = generateSketchLine({
    x1: x + headWidth,
    y1: midY + headWidth,
    x2: x,
    y2: midY,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed + 2,
  });

  return [...shaft, ...topWing, ...bottomWing];
}

/**
 * Generates a sketchy `V` (`down`) or `^` (`up`) chevron inside the given box.
 *
 * @param options - Box dimensions, direction, stroke, and seed options.
 * @returns Array of SVG paths forming the chevron.
 */
export function generateSketchChevron(
  options: SketchChevronOptions,
): readonly SketchPath[] {
  if (options.width <= 0 || options.height <= 0) {
    return [];
  }

  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const midX = x + options.width / 2;
  const topY = y;
  const bottomY = y + options.height;
  const strokeWidth = options.strokeWidth ?? SKETCH_STROKE.defaultStrokeWidth;
  const roughness = options.roughness ?? SKETCH_STROKE.fineRoughness;

  const leftArm = generateSketchLine({
    x1: x,
    y1: options.direction === "down" ? topY : bottomY,
    x2: midX,
    y2: options.direction === "down" ? bottomY : topY,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed,
  });
  const rightArm = generateSketchLine({
    x1: midX,
    y1: options.direction === "down" ? bottomY : topY,
    x2: x + options.width,
    y2: options.direction === "down" ? topY : bottomY,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed + 1,
  });

  return [...leftArm, ...rightArm];
}

/**
 * Generates a sketchy `−` (`minus`) or `+` (`plus`) glyph for slider step buttons.
 *
 * @param options - Box dimensions, symbol, stroke, and seed options.
 * @returns Array of SVG paths forming the glyph.
 */
export function generateSketchStepGlyph(
  options: SketchStepGlyphOptions,
): readonly SketchPath[] {
  if (options.width <= 0 || options.height <= 0) {
    return [];
  }

  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const midX = x + options.width / 2;
  const midY = y + options.height / 2;
  const strokeWidth = options.strokeWidth ?? SKETCH_STROKE.defaultStrokeWidth;
  const roughness = options.roughness ?? SKETCH_STROKE.defaultRoughness;

  const horizontal = generateSketchLine({
    x1: x,
    y1: midY,
    x2: x + options.width,
    y2: midY,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed,
  });

  if (options.symbol === "minus") {
    return horizontal;
  }

  const vertical = generateSketchLine({
    x1: midX,
    y1: y,
    x2: midX,
    y2: y + options.height,
    stroke: options.stroke,
    strokeWidth,
    roughness,
    seed: options.seed + 1,
  });

  return [...horizontal, ...vertical];
}
