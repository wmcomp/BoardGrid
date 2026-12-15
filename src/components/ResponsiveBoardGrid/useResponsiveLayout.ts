import {
  type PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import type { LayoutItem } from '../BoardGrid/index.js';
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
  // Width changes inside a breakpoint and edits to inactive boards must not
  // regenerate groups or replace the active gesture's input references.
  const layout = useMemo(
    () =>
      materializeLayout(
        source,
        sourceCols,
        cols,
        itemsPerRow,
        rows,
        allowOverlap,
      ),
    [source, sourceCols, cols, itemsPerRow, rows, allowOverlap],
  );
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
