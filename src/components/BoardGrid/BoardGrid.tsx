import { type PropsWithChildren, useMemo } from 'react';
import { defaultColumns, emptyLayouts, rootPath } from './constant.js';
import { GridSurface } from './GridSurface.js';
import { createLayout } from './layout.js';
import type { BoardGridProps } from './props.js';

export function BoardGrid<T extends object = PropsWithChildren>({
  autoPlaceOnDrop = false,
  canDrop,
  className,
  layouts = emptyLayouts,
  cols = defaultColumns,
  rows,
  itemsPerRow,
  gap = 0,
  onChange,
  readOnly,
  showResizeHandles = true,
  transferGroup,
  verticalCompact = false,
  ...presentation
}: BoardGridProps<T>) {
  if (
    !Number.isFinite(gap) ||
    gap < 0 ||
    (presentation.rowHeight !== undefined &&
      (!Number.isFinite(presentation.rowHeight) || presentation.rowHeight <= 0))
  ) {
    throw new RangeError('Invalid grid gap or row height');
  }
  const items = useMemo(
    () => createLayout(layouts, { cols, itemsPerRow, rows, verticalCompact }),
    [layouts, cols, itemsPerRow, rows, verticalCompact],
  );
  const board = useMemo(
    () => ({
      autoPlaceOnDrop,
      canDrop,
      cols,
      items,
      layouts,
      onChange: readOnly ? undefined : onChange,
      rows,
      showResizeHandles,
      transferGroup,
      verticalCompact,
    }),
    [
      autoPlaceOnDrop,
      canDrop,
      cols,
      items,
      layouts,
      onChange,
      readOnly,
      rows,
      showResizeHandles,
      transferGroup,
      verticalCompact,
    ],
  );
  return (
    <div className={className}>
      <GridSurface
        {...presentation}
        board={board}
        cols={cols}
        gap={gap}
        items={items}
        path={rootPath}
        rows={rows}
      />
    </div>
  );
}
