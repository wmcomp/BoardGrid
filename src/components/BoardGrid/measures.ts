import { countRows } from './layout.js';
import type { Surface } from './surface.js';

export function rowStep(
  height: number,
  rows: number,
  gap: number,
  scale: number,
  style?: CSSStyleDeclaration,
) {
  const actual = Number.parseFloat(style?.rowGap ?? '');
  return (height + (Number.isFinite(actual) ? actual : gap) * scale) / rows;
}

export function measures<T extends object>(element: Element, grid: Surface<T>) {
  const rect = element.getBoundingClientRect();
  const total = grid.rows ?? countRows(grid.items);
  const rows = grid.projection?.displayRow(total) ?? total;
  const [x, y] = grid.gap;
  const css =
    x || y
      ? element.ownerDocument.defaultView?.getComputedStyle(element)
      : undefined;
  const horizontal = Number.parseFloat(css?.columnGap ?? '');
  const vertical = Number.parseFloat(css?.rowGap ?? '');
  const gapX = Number.isFinite(horizontal) ? horizontal : x;
  const gapY = Number.isFinite(vertical) ? vertical : y;
  // getBoundingClientRect is scaled, but computed gaps are CSS pixels.
  const scale = grid.board.transformScale;
  return {
    gapX,
    gapY,
    rect,
    unitX: (rect.width + gapX * scale) / grid.cols,
    unitY: rowStep(
      rect.height,
      grid.projection?.offset(rows) ?? rows,
      gapY,
      scale,
    ),
  };
}

// Nested grids have their own header, insets and gap limits. Freeze their
// real cell dimensions for the duration of a resize or transfer.
export function surfaceCellSize<T extends object>(
  element: Element | null,
  grid: Surface<T>,
  cells?: ReturnType<typeof measures>,
) {
  const fallback = grid.board.options.cellSize;
  if (!element || (!grid.path.length && fallback)) return fallback;
  const { gapX, gapY, unitX, unitY } = cells ?? measures(element, grid);
  const scale = grid.board.transformScale;
  const width = unitX / scale - gapX;
  const height = unitY / scale - gapY;
  return width > 0 && height > 0 ? { gapX, gapY, height, width } : fallback;
}

export function dropPosition<T extends object>(
  { rect, unitX, unitY }: ReturnType<typeof measures>,
  grid: Surface<T>,
  point: { clientX: number; clientY: number },
  item: { w: number; h: number },
) {
  if (!unitX || !unitY) return;
  const offset = (point.clientY - rect.top) / unitY;
  const row = Math.round(
    (grid.projection?.rowAt(offset) ?? offset) - item.h / 2,
  );
  return {
    x: Math.max(
      0,
      Math.min(
        grid.cols - item.w,
        Math.round((point.clientX - rect.left) / unitX - item.w / 2),
      ),
    ),
    y: Math.max(
      0,
      Math.min(
        (grid.rows ?? Infinity) - item.h,
        grid.projection?.layoutRow(row) ?? row,
      ),
    ),
  };
}
