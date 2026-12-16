import type { Surface } from './interaction.js';
import { countRows } from './layout.js';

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
  const rows = grid.rows ?? countRows(grid.items);
  const [x, y] = grid.gap;
  const css =
    x || y
      ? element.ownerDocument.defaultView?.getComputedStyle(element)
      : undefined;
  const horizontal = Number.parseFloat(css?.columnGap ?? '');
  // getBoundingClientRect is scaled, but computed gaps are CSS pixels.
  const scale = grid.board.transformScale;
  return {
    rect,
    unitX:
      (rect.width + (Number.isFinite(horizontal) ? horizontal : x) * scale) /
      grid.cols,
    unitY: rowStep(rect.height, rows, y, scale, css),
  };
}

export function dropPosition<T extends object>(
  element: Element,
  grid: Surface<T>,
  point: { clientX: number; clientY: number },
  item: { w: number; h: number },
) {
  const { rect, unitX, unitY } = measures(element, grid);
  if (!unitX || !unitY) return;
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
        Math.round((point.clientY - rect.top) / unitY - item.h / 2),
      ),
    ),
  };
}
