import type { PropsWithChildren } from 'react';
import { BoardGrid } from '../BoardGrid/index.js';
import { isGapMap } from './layout.js';
import type { ResponsiveBoardGridProps } from './types.js';
import { useResponsiveLayout } from './useResponsiveLayout.js';

export function ResponsiveBoardGrid<T extends object = PropsWithChildren>({
  breakpoints,
  cols,
  gap,
  initialWidth,
  itemsPerRow,
  layouts,
  onBreakpointChange,
  onChange,
  onWidthChange,
  width,
  ...board
}: ResponsiveBoardGridProps<T>) {
  const active = useResponsiveLayout({
    allowOverlap: board.allowOverlap,
    breakpoints,
    cols,
    initialWidth,
    itemsPerRow,
    layouts,
    onBreakpointChange,
    onChange,
    onWidthChange,
    rows: board.rows,
    width,
  });
  return (
    <BoardGrid
      {...board}
      cols={active.cols}
      containerRef={active.containerRef}
      gap={isGapMap(gap) ? gap[active.breakpoint] : gap}
      itemsPerRow={
        itemsPerRow === undefined
          ? undefined
          : Math.min(active.cols, itemsPerRow)
      }
      layoutKey={active.breakpoint}
      layouts={active.layout}
      onChange={active.onChange}
    />
  );
}
