import { useEffect, useRef, useState, type RefObject } from "react";

/** Measured pixel dimensions of an observed HTML element. */
interface ElementSize {
  /** Element width in CSS pixels. */
  readonly width: number;
  /** Element height in CSS pixels. */
  readonly height: number;
}

/**
 * Observes an HTML element's rendered bounding box via `ResizeObserver` and
 * returns a ref alongside its current pixel dimensions.
 *
 * @returns Ref to attach to the target element and its measured `{ width, height }`.
 */
export function useElementSize<T extends HTMLElement>(): {
  readonly ref: RefObject<T | null>;
  readonly size: ElementSize;
} {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    const updateSize = (nextWidth: number, nextHeight: number) => {
      const width = Math.round(nextWidth);
      const height = Math.round(nextHeight);
      setSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };

    const rect = element.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    if (typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(() => {
      const nextRect = element.getBoundingClientRect();
      updateSize(nextRect.width, nextRect.height);
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, size };
}
