import type { PropsWithChildren } from 'react';
import { BoardGrid } from '../BoardGrid/index.js';
import type { ResponsiveBoardGridProps } from './types.js';
import { useResponsiveLayout } from './useResponsiveLayout.js';

export function ResponsiveBoardGrid<T extends object = PropsWithChildren>({
  breakpoints,
  cols,
  containerPadding,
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
    cellSize: board.cellSize,
    collapsedGroupHeight:
      (board.collapsibleGroups ?? board.collapsedGroups !== undefined)
        ? board.collapsedGroupHeight
        : undefined,
    cols,
    compactor: board.compactor,
    containerPadding,
    gap,
    initialWidth,
    itemsPerRow,
    layouts,
    onBreakpointChange,
    onChange,
    onWidthChange,
    rowHeight: board.rowHeight,
    rows: board.rows,
    width,
  });
  return (
    <BoardGrid
      {...board}
      cellSize={active.cellSize}
      cols={active.cols}
      containerPadding={active.containerPadding}
      containerRef={active.containerRef}
      gap={active.gap}
      itemsPerRow={
        itemsPerRow === undefined
          ? undefined
          : Math.min(active.cols, itemsPerRow)
      }
      layoutKey={active.breakpoint}
      layouts={active.boardInput}
      onChange={active.onChange}
    />
  );
}
