import type { RowProjection } from './displayRows.js';
import type { BoardDropEvent, BoardEvents, DropConfig } from './events.js';
import type { GridCellSize, LayoutInput, LayoutItem } from './types.js';
import { sameGridOptions, type useGridOptions } from './useGridOptions.js';
import { type GroupCollapse, sameCollapse } from './useGroupCollapse.js';

export type GroupPreview<T extends object> = {
  layouts: LayoutItem<T>[];
  path: readonly string[];
};

export type Board<T extends object> = {
  autoGrowGroups: boolean;
  autoGrowGroupsOnResize: boolean;
  collapse?: GroupCollapse;
  growth?: GroupPreview<T>;
  setGrowth: (preview?: GroupPreview<T>) => void;
  autoPlaceOnDrop: boolean;
  canDrop?: (next: LayoutItem<T>[]) => boolean;
  options: ReturnType<typeof useGridOptions>;
  padding: readonly [number, number];
  events: BoardEvents<T>;
  transformScale: number;
  dragCancel?: string;
  dragHandle?: string;
  dragThreshold: number;
  dropConfig?: DropConfig<T>;
  onDrop?: (event: BoardDropEvent<T>) => void;
  items: LayoutItem<T>[];
  layouts: readonly LayoutInput<T>[];
  layoutKey?: string;
  onChange?: (items: LayoutItem<T>[]) => void;
  showResizeHandles: boolean;
  transferGroup?: string;
};

export type Surface<T extends object> = {
  board: Board<T>;
  cellSize?: GridCellSize;
  projection?: RowProjection<T>;
  path: readonly string[];
  items: LayoutItem<T>[];
  cols: number;
  gap: readonly [number, number];
  rowHeight?: number;
  rows?: number;
};

// Compaction rebuilds child arrays. Compare references on the original input.
export function sameInputs<T extends object>(
  a: readonly LayoutInput<T>[],
  b: readonly LayoutInput<T>[],
) {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index];
    if (item === other) return true;
    const keys = Object.keys(item) as (keyof LayoutInput<T>)[];
    return (
      keys.length === Object.keys(other).length &&
      keys.every((key) => {
        if (!(key in other)) return false;
        if (item[key] === other[key]) return true;
        // JSX often creates a new { pixels } literal during a live preview.
        return (
          key === 'aspectRatio' &&
          typeof item.aspectRatio === 'object' &&
          typeof other.aspectRatio === 'object' &&
          item.aspectRatio.pixels === other.aspectRatio.pixels
        );
      })
    );
  });
}

export function sameGeometry<T extends object>(
  a: LayoutItem<T>[],
  b: LayoutItem<T>[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index];
    if (item === other) return true;
    return (
      item.i === other.i &&
      item.x === other.x &&
      item.y === other.y &&
      item.w === other.w &&
      item.h === other.h &&
      (item.children === other.children ||
        (!!item.children &&
          !!other.children &&
          sameGeometry(item.children, other.children)))
    );
  });
}

// Compare the whole tree because a new custom compactor can move children
// without changing the parent rectangle.
export function compatibleSurface<T extends object>(
  previous: Surface<T>,
  grid: Surface<T>,
) {
  return (
    !!grid.board.onChange &&
    sameGridOptions(previous.board.options, grid.board.options) &&
    previous.board.transformScale === grid.board.transformScale &&
    previous.board.padding[0] === grid.board.padding[0] &&
    previous.board.padding[1] === grid.board.padding[1] &&
    previous.board.dragCancel === grid.board.dragCancel &&
    previous.board.dragHandle === grid.board.dragHandle &&
    previous.board.dragThreshold === grid.board.dragThreshold &&
    previous.board.layoutKey === grid.board.layoutKey &&
    previous.board.autoGrowGroups === grid.board.autoGrowGroups &&
    previous.board.autoGrowGroupsOnResize ===
      grid.board.autoGrowGroupsOnResize &&
    sameCollapse(previous.board.collapse, grid.board.collapse) &&
    previous.board.showResizeHandles === grid.board.showResizeHandles &&
    previous.board.transferGroup === grid.board.transferGroup &&
    previous.cols === grid.cols &&
    previous.rows === grid.rows &&
    previous.rowHeight === grid.rowHeight &&
    previous.gap[0] === grid.gap[0] &&
    previous.gap[1] === grid.gap[1] &&
    previous.path.length === grid.path.length &&
    previous.path.every((part, index) => part === grid.path[index]) &&
    sameInputs(previous.board.layouts, grid.board.layouts) &&
    sameGeometry(previous.board.items, grid.board.items) &&
    (!grid.path.length || sameGeometry(previous.items, grid.items))
  );
}
