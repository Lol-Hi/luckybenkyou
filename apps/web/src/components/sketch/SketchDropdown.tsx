import {
  SKETCH_COLORS,
  SKETCH_SEEDS,
  generateSketchChevron,
  generateSketchRect,
  hashSeed,
  resolveDropdownPreset,
  type SketchDropdownState,
} from "@luckybenkyou/sketch-kit";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { SketchSvgBox } from "./SketchSvgBox.js";
import { useElementSize } from "./useElementSize.js";

/** Single selectable item for {@link SketchDropdown}. */
interface SketchDropdownOption {
  /** Underlying option value submitted on selection. */
  readonly value: string;
  /** Visible option label shown in trigger and menu. */
  readonly label: string;
}

/** Props for {@link SketchDropdown}. */
interface SketchDropdownProps {
  /** Visible field label displayed above or beside the dropdown. */
  readonly label: string;
  /** Available options to select from. */
  readonly options: readonly SketchDropdownOption[];
  /** Currently selected option value. */
  readonly value: string;
  /** Callback invoked with the selected option value. */
  readonly onChange: (value: string) => void;
  /** Disables interaction when `true`. */
  readonly disabled?: boolean;
  /** Optional deterministic roughjs seed override. */
  readonly seed?: number;
  /** Optional CSS class name. */
  readonly className?: string;
}

const CHEVRON_BOX_SIZE = 34;

/**
 * Hand-drawn sharp-cornered purple dropdown with a square chevron toggle and
 * a floating overlay listbox (`z-index: 20`) featuring `#d0bfff` hachure hover
 * highlights, full keyboard navigation, and outside-click dismissal.
 *
 * @param props - Component props.
 */
export function SketchDropdown({
  label,
  options,
  value,
  onChange,
  disabled = false,
  seed = SKETCH_SEEDS.dropdown,
  className,
}: SketchDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(
      0,
      options.findIndex((option) => option.value === value),
    ),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { ref: triggerBoxRef, size: triggerSize } =
    useElementSize<HTMLButtonElement>();
  const { ref: menuRef, size: menuSize } = useElementSize<HTMLUListElement>();

  const labelId = useId();
  const listboxId = useId();

  const state: SketchDropdownState = disabled
    ? "disabled"
    : isOpen
      ? "open"
      : "idle";
  const preset = resolveDropdownPreset(state);

  const selectedOption =
    options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleOutsidePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsidePointerDown);
    return () =>
      document.removeEventListener("mousedown", handleOutsidePointerDown);
  }, [isOpen]);

  const triggerPaths = useMemo(() => {
    if (triggerSize.width <= 0 || triggerSize.height <= 0) {
      return [];
    }

    const outer = generateSketchRect({
      width: triggerSize.width,
      height: triggerSize.height,
      stroke: preset.borderStroke,
      fill: SKETCH_COLORS.paperBg,
      fillStyle: "solid",
      rounded: false,
      seed,
    });

    const chevronX = Math.max(0, triggerSize.width - CHEVRON_BOX_SIZE);
    const chevronBox = generateSketchRect({
      width: CHEVRON_BOX_SIZE,
      height: triggerSize.height,
      x: chevronX,
      y: 0,
      stroke: preset.borderStroke,
      fill: preset.chevronButtonFill,
      fillStyle: preset.chevronButtonFillStyle,
      rounded: false,
      seed: seed + 1,
    });

    const chevronGlyph = generateSketchChevron({
      width: 14,
      height: 10,
      x: chevronX + (CHEVRON_BOX_SIZE - 14) / 2,
      y: (triggerSize.height - 10) / 2,
      direction: isOpen ? "up" : "down",
      stroke: preset.chevronColor,
      strokeWidth: 2.25,
      seed: seed + 2,
    });

    return [...outer, ...chevronBox, ...chevronGlyph];
  }, [triggerSize.width, triggerSize.height, preset, isOpen, seed]);

  const menuPaths = useMemo(() => {
    if (!isOpen || menuSize.width <= 0 || menuSize.height <= 0) {
      return [];
    }

    return generateSketchRect({
      width: menuSize.width,
      height: menuSize.height,
      stroke: preset.borderStroke,
      fill: SKETCH_COLORS.paperBg,
      fillStyle: "solid",
      rounded: false,
      seed: SKETCH_SEEDS.dropdownMenu,
    });
  }, [isOpen, menuSize.width, menuSize.height, preset.borderStroke]);

  function openMenu() {
    if (disabled || options.length === 0) {
      return;
    }
    const idx = Math.max(
      0,
      options.findIndex((option) => option.value === value),
    );
    setActiveIndex(idx);
    setIsOpen(true);
  }

  function selectOption(index: number) {
    const option = options[index];
    if (!option) {
      return;
    }
    onChange(option.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || options.length === 0) {
      return;
    }

    if (!isOpen) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    switch (event.key) {
      case "Escape":
        event.preventDefault();
        setIsOpen(false);
        break;
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % options.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        selectOption(activeIndex);
        break;
    }
  }

  const highlightIndex = hoveredIndex ?? activeIndex;

  return (
    <div
      ref={containerRef}
      className={
        className ? `sketch-dropdown ${className}` : "sketch-dropdown"
      }
    >
      <span id={labelId} className="sketch-dropdown__label">
        {label}
      </span>

      <div className="sketch-dropdown__control">
        <button
          ref={(node) => {
            triggerRef.current = node;
            triggerBoxRef.current = node;
          }}
          type="button"
          disabled={disabled}
          aria-labelledby={labelId}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          className="sketch-dropdown__trigger"
          style={{ color: preset.textColor }}
          onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
          onKeyDown={handleTriggerKeyDown}
        >
          <SketchSvgBox
            width={triggerSize.width}
            height={triggerSize.height}
            paths={triggerPaths}
          />
          <span className="sketch-dropdown__value">
            {selectedOption?.label ?? ""}
          </span>
        </button>

        {isOpen && (
          <ul
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            className="sketch-dropdown__menu"
          >
            <SketchSvgBox
              width={menuSize.width}
              height={menuSize.height}
              paths={menuPaths}
            />
            {options.map((option, index) => {
              const isSelected = option.value === value;
              const isHighlighted = highlightIndex === index;

              return (
                <SketchDropdownItem
                  key={option.value}
                  option={option}
                  isSelected={isSelected}
                  isHighlighted={isHighlighted}
                  highlightFill={preset.optionHoverFill}
                  highlightFillStyle={preset.optionHoverFillStyle}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onClick={() => selectOption(index)}
                />
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

interface SketchDropdownItemProps {
  readonly option: SketchDropdownOption;
  readonly isSelected: boolean;
  readonly isHighlighted: boolean;
  readonly highlightFill: string;
  readonly highlightFillStyle: "hachure" | "cross-hatch" | "solid" | "none";
  readonly onMouseEnter: () => void;
  readonly onMouseLeave: () => void;
  readonly onClick: () => void;
}

function SketchDropdownItem({
  option,
  isSelected,
  isHighlighted,
  highlightFill,
  highlightFillStyle,
  onMouseEnter,
  onMouseLeave,
  onClick,
}: SketchDropdownItemProps) {
  const { ref, size } = useElementSize<HTMLLIElement>();

  const highlightPaths = useMemo(() => {
    if (!isHighlighted || size.width <= 0 || size.height <= 0) {
      return [];
    }
    return generateSketchRect({
      width: Math.max(0, size.width - 8),
      height: Math.max(0, size.height - 4),
      x: 4,
      y: 2,
      stroke: "none",
      fill: highlightFill,
      fillStyle: highlightFillStyle,
      strokeWidth: 0,
      rounded: false,
      seed: hashSeed(`dropdown-item-${option.value}`),
    });
  }, [
    isHighlighted,
    size.width,
    size.height,
    highlightFill,
    highlightFillStyle,
    option.value,
  ]);

  return (
    <li
      ref={ref}
      role="option"
      aria-selected={isSelected}
      className={
        isHighlighted
          ? "sketch-dropdown__option sketch-dropdown__option--highlighted"
          : "sketch-dropdown__option"
      }
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
    >
      <SketchSvgBox width={size.width} height={size.height} paths={highlightPaths} />
      <span className="sketch-dropdown__option-label">{option.label}</span>
    </li>
  );
}
