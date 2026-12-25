import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  SKETCH_STROKE,
  SKETCH_TYPOGRAPHY,
  generateSketchEllipse,
  generateSketchLine,
  generateSketchRect,
  generateSketchStepGlyph,
} from "@luckybenkyou/sketch-kit";
import { useCallback, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { SketchSvgBox, type SketchBoxSize } from "./SketchSvgBox";

/** Props for `SketchSlider`. */
interface SketchSliderProps {
  /** Minimum integer value (inclusive). */
  readonly min: number;
  /** Maximum integer value (inclusive). */
  readonly max: number;
  /** Current integer value. */
  readonly value: number;
  /** Callback invoked when the user drags, taps, or steps the value. */
  readonly onChange: (nextValue: number) => void;
  /** Accessible label for the slider control. */
  readonly accessibilityLabel?: string;
}

const THUMB_SIZE = 24;
const TRACK_ROW_HEIGHT = 36;
const STEP_BTN_SIZE = 34;

function clampInt(raw: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(raw)));
}

/**
 * Hand-drawn discrete integer slider (`min`..`max`) supporting `PanResponder`
 * drag/tap gestures on the track alongside sharp purple `−` / `+` step buttons
 * that disable at the range extremes.
 *
 * @param props - Range bounds, current value, change callback, and accessibility label.
 * @returns Sketchy slider row with step buttons and value readout.
 */
export function SketchSlider({
  min,
  max,
  value,
  onChange,
  accessibilityLabel = "Quiz length",
}: SketchSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const latestRef = useRef({ min, max, trackWidth, onChange });
  latestRef.current = { min, max, trackWidth, onChange };

  const updateFromLocationX = useCallback((locationX: number) => {
    const {
      min: curMin,
      max: curMax,
      trackWidth: width,
      onChange: emit,
    } = latestRef.current;
    if (width <= 0 || curMax <= curMin) {
      return;
    }
    const ratio = Math.max(0, Math.min(1, locationX / width));
    const next = clampInt(curMin + ratio * (curMax - curMin), curMin, curMax);
    emit(next);
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          updateFromLocationX(event.nativeEvent.locationX);
        },
        onPanResponderMove: (event) => {
          updateFromLocationX(event.nativeEvent.locationX);
        },
      }),
    [updateFromLocationX],
  );

  const ratio = max > min ? (value - min) / (max - min) : 0;
  const clampedRatio = Math.max(0, Math.min(1, ratio));
  const thumbLeft =
    trackWidth > 0 ? clampedRatio * Math.max(0, trackWidth - THUMB_SIZE) : 0;
  const activeEndX = Math.round(thumbLeft + THUMB_SIZE / 2);

  const trackPaths = useMemo(() => {
    if (trackWidth <= 0) {
      return [];
    }
    const midY = TRACK_ROW_HEIGHT / 2;
    const baseLine = generateSketchLine({
      x1: 0,
      y1: midY,
      x2: trackWidth,
      y2: midY,
      stroke: SKETCH_COLORS.purpleFillLight,
      strokeWidth: 4,
      seed: SKETCH_SEEDS.sliderTrack,
    });
    const activeLine =
      activeEndX > 2
        ? generateSketchLine({
            x1: 0,
            y1: midY,
            x2: activeEndX,
            y2: midY,
            stroke: SKETCH_COLORS.purpleStroke,
            strokeWidth: 4,
            seed: SKETCH_SEEDS.sliderTrack + 1,
          })
        : [];
    return [...baseLine, ...activeLine];
  }, [trackWidth, activeEndX]);

  const thumbPaths = useMemo(
    () =>
      generateSketchEllipse({
        cx: THUMB_SIZE / 2,
        cy: THUMB_SIZE / 2,
        width: THUMB_SIZE - 2,
        height: THUMB_SIZE - 2,
        stroke: SKETCH_COLORS.purpleStroke,
        fill: SKETCH_COLORS.purpleTrack,
        fillStyle: "solid",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        seed: SKETCH_SEEDS.sliderThumb,
      }),
    [],
  );

  return (
    <View style={{ gap: 2, paddingBottom: 22 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          paddingHorizontal: STEP_BTN_SIZE + 10,
        }}
      >
        <Text
          style={{
            fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
            fontSize: 14,
            color: SKETCH_COLORS.ink,
          }}
        >
          {min}
        </Text>
        <Text
          style={{
            fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
            fontSize: 14,
            color: SKETCH_COLORS.ink,
          }}
        >
          {max}
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <StepButton
          symbol="minus"
          disabled={value <= min}
          accessibilityLabel={`Decrease ${accessibilityLabel}`}
          onPress={() => onChange(clampInt(value - 1, min, max))}
        />

        <View
          accessibilityRole="adjustable"
          accessibilityLabel={accessibilityLabel}
          accessibilityValue={{ min, max, now: value }}
          onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
          {...panResponder.panHandlers}
          style={{
            flex: 1,
            height: TRACK_ROW_HEIGHT,
            justifyContent: "center",
          }}
        >
          {trackWidth > 0 && (
            <Svg
              pointerEvents="none"
              width={trackWidth + 8}
              height={TRACK_ROW_HEIGHT}
              viewBox={`-4 0 ${trackWidth + 8} ${TRACK_ROW_HEIGHT}`}
              style={{ position: "absolute", left: -4, top: 0 }}
            >
              {trackPaths.map((path, index) => (
                <Path
                  key={index}
                  d={path.d}
                  stroke={path.stroke}
                  strokeWidth={path.strokeWidth}
                  fill={path.fill}
                  strokeLinecap={path.strokeLinecap ?? "round"}
                  strokeLinejoin={path.strokeLinejoin ?? "round"}
                />
              ))}
            </Svg>
          )}

          {trackWidth > 0 && (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                left: thumbLeft,
                top: (TRACK_ROW_HEIGHT - (THUMB_SIZE + 8)) / 2,
                width: THUMB_SIZE,
                height: THUMB_SIZE + 8,
                alignItems: "center",
                overflow: "visible",
              }}
            >
              <Svg
                width={THUMB_SIZE + 8}
                height={THUMB_SIZE + 8}
                viewBox={`-4 -4 ${THUMB_SIZE + 8} ${THUMB_SIZE + 8}`}
              >
                {thumbPaths.map((path, index) => (
                  <Path
                    key={index}
                    d={path.d}
                    stroke={path.stroke}
                    strokeWidth={path.strokeWidth}
                    fill={path.fill}
                    strokeLinecap={path.strokeLinecap ?? "round"}
                    strokeLinejoin={path.strokeLinejoin ?? "round"}
                  />
                ))}
              </Svg>

              <Text
                style={{
                  position: "absolute",
                  top: THUMB_SIZE + 6,
                  minWidth: 28,
                  textAlign: "center",
                  fontFamily: SKETCH_TYPOGRAPHY.fontFamilyMobile,
                  fontSize: 15,
                  color: SKETCH_COLORS.purpleStroke,
                }}
              >
                {value}
              </Text>
            </View>
          )}
        </View>

        <StepButton
          symbol="plus"
          disabled={value >= max}
          accessibilityLabel={`Increase ${accessibilityLabel}`}
          onPress={() => onChange(clampInt(value + 1, min, max))}
        />
      </View>
    </View>
  );
}

interface StepButtonProps {
  readonly symbol: "minus" | "plus";
  readonly disabled: boolean;
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
}

function StepButton({
  symbol,
  disabled,
  accessibilityLabel,
  onPress,
}: StepButtonProps) {
  const stroke = disabled
    ? SKETCH_COLORS.disabledStroke
    : SKETCH_COLORS.purpleStroke;
  const fill = disabled
    ? SKETCH_COLORS.disabledFill
    : SKETCH_COLORS.purpleFillLight;
  const glyphColor = disabled
    ? SKETCH_COLORS.disabledText
    : SKETCH_COLORS.purpleStroke;

  const buildPaths = useCallback(
    (size: SketchBoxSize) =>
      generateSketchRect({
        width: size.width,
        height: size.height,
        stroke,
        fill,
        fillStyle: "hachure",
        strokeWidth: SKETCH_STROKE.defaultStrokeWidth,
        rounded: false,
        seed:
          symbol === "minus"
            ? SKETCH_SEEDS.sliderStep
            : SKETCH_SEEDS.sliderStep + 1,
      }),
    [stroke, fill, symbol],
  );

  const glyphPaths = generateSketchStepGlyph({
    width: 14,
    height: 14,
    symbol,
    stroke: glyphColor,
    strokeWidth: 2.5,
    seed: SKETCH_SEEDS.sliderStep + 10,
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
    >
      <SketchSvgBox
        buildPaths={buildPaths}
        style={{
          width: STEP_BTN_SIZE,
          height: STEP_BTN_SIZE,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={20} height={20} viewBox="-3 -3 20 20" pointerEvents="none">
          {glyphPaths.map((path, index) => (
            <Path
              key={index}
              d={path.d}
              stroke={path.stroke}
              strokeWidth={path.strokeWidth}
              fill={path.fill}
              strokeLinecap={path.strokeLinecap ?? "round"}
              strokeLinejoin={path.strokeLinejoin ?? "round"}
            />
          ))}
        </Svg>
      </SketchSvgBox>
    </Pressable>
  );
}
