import {
  type PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {
  isWrapCompactor,
  type LayoutInput,
  type LayoutItem,
  sameInputs,
  useCellSize,
} from '../BoardGrid/index.js';
import { materializeLayout, selectLayout } from './layout.js';
import type { ResponsiveLayoutProps } from './types.js';
import { useContainerWidth } from './useContainerWidth.js';

export function useResponsiveLayout<T extends object = PropsWithChildren>(
  options: ResponsiveLayoutProps<T>,
) {
  const {
    allowOverlap,
    itemsPerRow,
    layouts,
    onBreakpointChange,
    onChange,
    onWidthChange,
    rows,
  } = options;
  const container = useContainerWidth(options);
  const { mounted, width } = container;
  const active = selectLayout({
    ...options,
    width,
  });
  const { breakpoint, cols, source, sourceCols } = active;
  const cellSize = useCellSize(active.cellSize);
  const wrap = isWrapCompactor(options);
  const estimating =
    !mounted && !options.cellSize && !!cellSize && rows !== undefined;
  // Compare the authored cards before projection allocates new child arrays.
  // A status update during a gesture may copy the outer array on every render.
  const project = useMemo(() => {
    let cached:
      | {
          source: readonly LayoutInput<T>[];
          layout: LayoutItem<T>[];
          provisional: boolean;
        }
      | undefined;
    return (input: readonly LayoutInput<T>[]) => {
      if (cached && sameInputs(cached.source, input)) return cached;
      const build = (size: typeof cellSize) =>
        materializeLayout(input, {
          allowOverlap,
          cellSize: size,
          cols,
          itemsPerRow,
          rows,
          sourceCols,
          wrap,
        });
      try {
        cached = { layout: build(cellSize), provisional: false, source: input };
      } catch (error) {
        // A container estimate can consume the last row before automatic
        // cards are placed. Retry at minimum sizes until the first reading.
        if (!estimating || !(error instanceof RangeError)) throw error;
        cached = { layout: build(undefined), provisional: true, source: input };
      }
      return cached;
    };
  }, [
    sourceCols,
    cols,
    itemsPerRow,
    rows,
    allowOverlap,
    cellSize,
    wrap,
    estimating,
  ]);
  const { layout, provisional } = project(source);
  const commit = useCallback(
    (next: LayoutItem<T>[]) =>
      onChange?.({ ...layouts, [breakpoint]: next }, breakpoint, next),
    [layouts, breakpoint, onChange],
  );
  const previous = useRef<{ breakpoint: string; cols: number; width: number }>(
    undefined,
  );
  useEffect(() => {
    if (!mounted) return;
    const last = previous.current;
    previous.current = { breakpoint, cols, width };
    if (last?.width !== width) onWidthChange?.(width);
    if (last?.breakpoint !== breakpoint || last.cols !== cols)
      onBreakpointChange?.(breakpoint, cols);
  }, [breakpoint, cols, mounted, onBreakpointChange, onWidthChange, width]);

  return {
    ...container,
    // At the authored width the board can assign positions itself. Passing
    // first-fit coordinates here would lose the original wrapping order.
    boardInput: sourceCols === cols && !provisional ? source : layout,
    breakpoint,
    cellSize,
    cols,
    containerPadding: active.containerPadding,
    gap: active.gap,
    layout,
    onChange: onChange ? commit : undefined,
  };
}
