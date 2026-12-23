import { SKETCH_COLORS, SKETCH_STROKE } from "./tokens.js";

/** Interactive state for sketchy buttons, checkboxes, and icon buttons. */
export type SketchControlState = "idle" | "hover" | "selected" | "disabled";

/** Roughjs fill pattern style used by container primitives. */
export type SketchFillStyle = "hachure" | "cross-hatch" | "solid" | "none";

/** Visual variant for rectangular action buttons. */
export type SketchButtonVariant = "primary" | "secondary" | "start" | "accent";

/** Kind of square icon button. */
export type SketchIconButtonKind = "close" | "back" | "settings";

/** Interactive state for the sketchy dropdown control. */
export type SketchDropdownState = "idle" | "open" | "disabled";

/** Interactive state for the sketchy toggle switch. */
export type SketchSwitchState = "inactive" | "active" | "disabled";

/** Visual state for an inline blank inside a sentence. */
export type SketchQuestionBlankState = "empty" | "filled" | "correct" | "wrong";

/** Visual state for a borderless multiple-choice option. */
export type SketchQuestionOptionState =
  | "idle"
  | "hover"
  | "selected"
  | "correct"
  | "wrong"
  | "correctHighlighted";

/** Resolved visual styling for a sketchy button. */
export interface SketchButtonPreset {
  readonly stroke: string;
  readonly fill: string;
  readonly fillStyle: SketchFillStyle;
  readonly textColor: string;
  readonly rounded: boolean;
  readonly strokeWidth: number;
}

/** Resolved visual styling for a square sketchy icon button. */
export interface SketchIconButtonPreset {
  readonly stroke: string;
  readonly fill: string;
  readonly fillStyle: SketchFillStyle;
  readonly iconColor: string;
  readonly rounded: false;
  readonly strokeWidth: number;
}

/** Resolved visual styling for a sketchy checkbox. */
export interface SketchCheckboxPreset {
  readonly boxStroke: string;
  readonly boxFill: string;
  readonly boxFillStyle: SketchFillStyle;
  readonly showCross: boolean;
  readonly crossStroke: string;
  readonly crossRoughness: number;
  readonly labelColor: string;
  readonly rounded: true;
}

/** Resolved visual styling for a sketchy dropdown and its menu. */
export interface SketchDropdownPreset {
  readonly borderStroke: string;
  readonly textColor: string;
  readonly chevronButtonFill: string;
  readonly chevronButtonFillStyle: SketchFillStyle;
  readonly chevronColor: string;
  readonly optionHoverFill: string;
  readonly optionHoverFillStyle: SketchFillStyle;
  readonly rounded: false;
}

/** Resolved visual styling for a sketchy toggle switch. */
export interface SketchSwitchPreset {
  readonly trackStroke: string;
  readonly trackFill: string;
  readonly thumbStroke: string;
  readonly thumbFill: string;
  readonly thumbTextColor: string;
  readonly thumbPosition: "left" | "right";
  readonly rounded: true;
}

/** Resolved visual styling for an inline question blank. */
export interface SketchQuestionBlankPreset {
  readonly underlineColor: string;
  readonly textColor: string;
  readonly furiganaColor: string;
}

/** Resolved visual styling for a borderless multiple-choice option. */
export interface SketchQuestionOptionPreset {
  readonly underlineCount: 0 | 1 | 2;
  readonly underlineColor: string;
  readonly textColor: string;
  readonly furiganaColor: string;
}

/** Resolved visual styling for the quiz progress bar. */
export interface SketchProgressBarPreset {
  readonly trackStroke: string;
  readonly fillColor: string;
  readonly fillStyle: SketchFillStyle;
  readonly rounded: true;
}

/**
 * Resolves stroke, fill, text color, and corner rounding for a sketchy button.
 *
 * @param variant - Semantic button variant (`primary`, `secondary`, `start`, or `accent`).
 * @param state - Current interaction state (`idle`, `hover`, `selected`, or `disabled`).
 * @returns Resolved preset matching the Excalidraw component specification.
 */
export function resolveButtonPreset(
  variant: SketchButtonVariant,
  state: SketchControlState,
): SketchButtonPreset {
  const rounded = variant !== "accent";
  const strokeWidth =
    variant === "start" || variant === "accent"
      ? SKETCH_STROKE.boldStrokeWidth
      : SKETCH_STROKE.defaultStrokeWidth;

  if (state === "disabled") {
    return {
      stroke: SKETCH_COLORS.disabledStroke,
      fill:
        variant === "secondary"
          ? SKETCH_COLORS.transparent
          : SKETCH_COLORS.disabledFill,
      fillStyle: variant === "secondary" ? "none" : "hachure",
      textColor: SKETCH_COLORS.disabledText,
      rounded,
      strokeWidth,
    };
  }

  switch (variant) {
    case "primary": {
      if (state === "selected") {
        return {
          stroke: SKETCH_COLORS.greenStroke,
          fill: SKETCH_COLORS.greenFillSolid,
          fillStyle: "solid",
          textColor: SKETCH_COLORS.ink,
          rounded,
          strokeWidth,
        };
      }
      return {
        stroke: SKETCH_COLORS.greenStroke,
        fill: SKETCH_COLORS.greenFillLight,
        fillStyle: state === "hover" ? "cross-hatch" : "hachure",
        textColor: SKETCH_COLORS.ink,
        rounded,
        strokeWidth,
      };
    }
    case "secondary": {
      if (state === "selected") {
        return {
          stroke: SKETCH_COLORS.blueStroke,
          fill: SKETCH_COLORS.blueFillSolid,
          fillStyle: "solid",
          textColor: SKETCH_COLORS.ink,
          rounded,
          strokeWidth,
        };
      }
      if (state === "hover") {
        return {
          stroke: SKETCH_COLORS.blueStroke,
          fill: SKETCH_COLORS.blueFillLight,
          fillStyle: "cross-hatch",
          textColor: SKETCH_COLORS.ink,
          rounded,
          strokeWidth,
        };
      }
      return {
        stroke: SKETCH_COLORS.blueStroke,
        fill: SKETCH_COLORS.transparent,
        fillStyle: "none",
        textColor: SKETCH_COLORS.ink,
        rounded,
        strokeWidth,
      };
    }
    case "start": {
      if (state === "selected") {
        return {
          stroke: SKETCH_COLORS.greenStroke,
          fill: SKETCH_COLORS.greenFillSolid,
          fillStyle: "solid",
          textColor: SKETCH_COLORS.ink,
          rounded,
          strokeWidth,
        };
      }
      return {
        stroke: SKETCH_COLORS.greenStartStroke,
        fill: SKETCH_COLORS.greenStartFill,
        fillStyle: state === "hover" ? "cross-hatch" : "hachure",
        textColor: SKETCH_COLORS.ink,
        rounded,
        strokeWidth,
      };
    }
    case "accent": {
      if (state === "selected") {
        return {
          stroke: SKETCH_COLORS.purpleStroke,
          fill: SKETCH_COLORS.purpleTrack,
          fillStyle: "solid",
          textColor: SKETCH_COLORS.white,
          rounded,
          strokeWidth,
        };
      }
      return {
        stroke: SKETCH_COLORS.purpleStroke,
        fill: SKETCH_COLORS.purpleFillLight,
        fillStyle: state === "hover" ? "cross-hatch" : "hachure",
        textColor: SKETCH_COLORS.ink,
        rounded,
        strokeWidth,
      };
    }
  }
}

/**
 * Resolves stroke, fill, and glyph color for square icon buttons (`close`, `back`, `settings`).
 *
 * @param kind - Icon button role (`close`, `back`, or `settings`).
 * @param state - Current interaction state.
 * @returns Resolved sharp-cornered icon button preset.
 */
export function resolveIconButtonPreset(
  kind: SketchIconButtonKind,
  state: SketchControlState,
): SketchIconButtonPreset {
  if (state === "disabled") {
    return {
      stroke: SKETCH_COLORS.disabledStroke,
      fill: SKETCH_COLORS.disabledFill,
      fillStyle: "hachure",
      iconColor: SKETCH_COLORS.disabledText,
      rounded: false,
      strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
    };
  }

  switch (kind) {
    case "close":
      return {
        stroke: SKETCH_COLORS.redStroke,
        fill:
          state === "selected"
            ? SKETCH_COLORS.redStroke
            : SKETCH_COLORS.redFillLight,
        fillStyle:
          state === "selected"
            ? "solid"
            : state === "hover"
              ? "cross-hatch"
              : "hachure",
        iconColor:
          state === "selected"
            ? SKETCH_COLORS.white
            : SKETCH_COLORS.redStroke,
        rounded: false,
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
      };
    case "back":
      return {
        stroke: SKETCH_COLORS.purpleStroke,
        fill:
          state === "selected"
            ? SKETCH_COLORS.purpleStroke
            : SKETCH_COLORS.purpleFillMid,
        fillStyle:
          state === "selected"
            ? "solid"
            : state === "hover"
              ? "cross-hatch"
              : "hachure",
        iconColor:
          state === "selected"
            ? SKETCH_COLORS.white
            : SKETCH_COLORS.purpleTrack,
        rounded: false,
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
      };
    case "settings":
      return {
        stroke: SKETCH_COLORS.greenStroke,
        fill:
          state === "selected"
            ? SKETCH_COLORS.greenStroke
            : SKETCH_COLORS.greenFillLight,
        fillStyle:
          state === "selected"
            ? "solid"
            : state === "hover"
              ? "cross-hatch"
              : "hachure",
        iconColor:
          state === "selected"
            ? SKETCH_COLORS.white
            : SKETCH_COLORS.greenStroke,
        rounded: false,
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
      };
  }
}

/**
 * Resolves box and red-X overlay styling for the sketchy checkbox.
 *
 * @param state - Current checkbox interaction state.
 * @returns Resolved checkbox preset.
 */
export function resolveCheckboxPreset(
  state: SketchControlState,
): SketchCheckboxPreset {
  if (state === "disabled") {
    return {
      boxStroke: SKETCH_COLORS.disabledStroke,
      boxFill: SKETCH_COLORS.transparent,
      boxFillStyle: "none",
      showCross: false,
      crossStroke: SKETCH_COLORS.redStroke,
      crossRoughness: SKETCH_STROKE.fineRoughness,
      labelColor: SKETCH_COLORS.disabledStroke,
      rounded: true,
    };
  }

  return {
    boxStroke: SKETCH_COLORS.purpleStroke,
    boxFill:
      state === "hover" ? SKETCH_COLORS.redFillMid : SKETCH_COLORS.transparent,
    boxFillStyle: state === "hover" ? "cross-hatch" : "none",
    showCross: state === "selected",
    crossStroke: SKETCH_COLORS.redStroke,
    crossRoughness: SKETCH_STROKE.fineRoughness,
    labelColor: SKETCH_COLORS.ink,
    rounded: true,
  };
}

/**
 * Resolves border, chevron button, and option-hover styling for the sketchy dropdown.
 *
 * @param state - Current dropdown state (`idle`, `open`, or `disabled`).
 * @returns Resolved dropdown preset.
 */
export function resolveDropdownPreset(
  state: SketchDropdownState,
): SketchDropdownPreset {
  if (state === "disabled") {
    return {
      borderStroke: SKETCH_COLORS.disabledStroke,
      textColor: SKETCH_COLORS.disabledText,
      chevronButtonFill: SKETCH_COLORS.transparent,
      chevronButtonFillStyle: "none",
      chevronColor: SKETCH_COLORS.disabledText,
      optionHoverFill: SKETCH_COLORS.purpleFillLight,
      optionHoverFillStyle: "hachure",
      rounded: false,
    };
  }

  const isOpen = state === "open";
  return {
    borderStroke: SKETCH_COLORS.purpleStroke,
    textColor: SKETCH_COLORS.ink,
    chevronButtonFill: isOpen
      ? SKETCH_COLORS.purpleStroke
      : SKETCH_COLORS.transparent,
    chevronButtonFillStyle: isOpen ? "solid" : "none",
    chevronColor: isOpen ? SKETCH_COLORS.white : SKETCH_COLORS.purpleStroke,
    optionHoverFill: SKETCH_COLORS.purpleFillLight,
    optionHoverFillStyle: "hachure",
    rounded: false,
  };
}

/**
 * Resolves track and sliding thumb styling for the sketchy toggle switch.
 *
 * @param state - Current switch state (`inactive`, `active`, or `disabled`).
 * @returns Resolved switch preset.
 */
export function resolveSwitchPreset(
  state: SketchSwitchState,
): SketchSwitchPreset {
  if (state === "disabled") {
    return {
      trackStroke: SKETCH_COLORS.disabledStroke,
      trackFill: SKETCH_COLORS.white,
      thumbStroke: SKETCH_COLORS.disabledStroke,
      thumbFill: SKETCH_COLORS.white,
      thumbTextColor: SKETCH_COLORS.disabledText,
      thumbPosition: "left",
      rounded: true,
    };
  }

  const isActive = state === "active";
  return {
    trackStroke: SKETCH_COLORS.purpleStroke,
    trackFill: SKETCH_COLORS.purpleSurface,
    thumbStroke: SKETCH_COLORS.purpleStroke,
    thumbFill: isActive
      ? SKETCH_COLORS.purpleTrack
      : SKETCH_COLORS.purpleSurface,
    thumbTextColor: SKETCH_COLORS.ink,
    thumbPosition: isActive ? "right" : "left",
    rounded: true,
  };
}

/**
 * Resolves underline, text, and furigana colors for an inline sentence blank.
 *
 * @param state - Blank state (`empty`, `filled`, `correct`, or `wrong`).
 * @returns Resolved colors for the inline blank.
 */
export function resolveQuestionBlankPreset(
  state: SketchQuestionBlankState,
): SketchQuestionBlankPreset {
  switch (state) {
    case "empty":
    case "filled":
      return {
        underlineColor: SKETCH_COLORS.blueStroke,
        textColor: SKETCH_COLORS.blueStroke,
        furiganaColor: SKETCH_COLORS.furiganaBlue,
      };
    case "correct":
      return {
        underlineColor: SKETCH_COLORS.greenStroke,
        textColor: SKETCH_COLORS.greenStroke,
        furiganaColor: SKETCH_COLORS.greenFillLight,
      };
    case "wrong":
      return {
        underlineColor: SKETCH_COLORS.redStroke,
        textColor: SKETCH_COLORS.redStroke,
        furiganaColor: SKETCH_COLORS.redFillMid,
      };
  }
}

/**
 * Resolves underline count and colors for a borderless multiple-choice option.
 *
 * @param state - Option state (`idle`, `hover`, `selected`, `correct`, `wrong`, or `correctHighlighted`).
 * @returns Resolved underline count and colors.
 */
export function resolveQuestionOptionPreset(
  state: SketchQuestionOptionState,
): SketchQuestionOptionPreset {
  switch (state) {
    case "idle":
      return {
        underlineCount: 0,
        underlineColor: SKETCH_COLORS.transparent,
        textColor: SKETCH_COLORS.ink,
        furiganaColor: SKETCH_COLORS.furiganaBlue,
      };
    case "hover":
      return {
        underlineCount: 1,
        underlineColor: SKETCH_COLORS.furiganaBlue,
        textColor: SKETCH_COLORS.ink,
        furiganaColor: SKETCH_COLORS.furiganaBlue,
      };
    case "selected":
      return {
        underlineCount: 2,
        underlineColor: SKETCH_COLORS.blueStroke,
        textColor: SKETCH_COLORS.ink,
        furiganaColor: SKETCH_COLORS.furiganaBlue,
      };
    case "correct":
      return {
        underlineCount: 2,
        underlineColor: SKETCH_COLORS.greenStroke,
        textColor: SKETCH_COLORS.greenStroke,
        furiganaColor: SKETCH_COLORS.greenFillLight,
      };
    case "wrong":
      return {
        underlineCount: 2,
        underlineColor: SKETCH_COLORS.redStroke,
        textColor: SKETCH_COLORS.redStroke,
        furiganaColor: SKETCH_COLORS.redFillMid,
      };
    case "correctHighlighted":
      return {
        underlineCount: 0,
        underlineColor: SKETCH_COLORS.transparent,
        textColor: SKETCH_COLORS.greenStroke,
        furiganaColor: SKETCH_COLORS.greenFillLight,
      };
  }
}

/**
 * Resolves colors and fill style for the quiz progress bar.
 *
 * @returns Resolved progress bar preset.
 */
export function resolveProgressBarPreset(): SketchProgressBarPreset {
  return {
    trackStroke: SKETCH_COLORS.ink,
    fillColor: SKETCH_COLORS.blueFillLight,
    fillStyle: "cross-hatch",
    rounded: true,
  };
}
