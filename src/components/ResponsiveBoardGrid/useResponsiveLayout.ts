import {
  type PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {
  type LayoutInput,
  type LayoutItem,
  sameInputs,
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
  const { breakpoint, cols, source, sourceCols } = selectLayout({
    ...options,
    width,
  });
  // Compare the authored cards before projection allocates new child arrays.
  // A status update during a gesture may copy the outer array on every render.
  const project = useMemo(() => {
    let cached:
      | {
          source: readonly LayoutInput<T>[];
          layout: LayoutItem<T>[];
        }
      | undefined;
    return (input: readonly LayoutInput<T>[]) => {
      if (cached && sameInputs(cached.source, input)) return cached.layout;
      const layout = materializeLayout(
        input,
        sourceCols,
        cols,
        itemsPerRow,
        rows,
        allowOverlap,
      );
      cached = { layout, source: input };
      return layout;
    };
  }, [sourceCols, cols, itemsPerRow, rows, allowOverlap]);
  const layout = project(source);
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
    breakpoint,
    cols,
    layout,
    onChange: onChange ? commit : undefined,
  };
}
