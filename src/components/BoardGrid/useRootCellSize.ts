import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getCellSize } from './coordinates.js';
import { observeWidth } from './observeWidth.js';
import type { BoardGridProps } from './props.js';
import type { LayoutInput } from './types.js';

export function hasPixelRatio<T extends object>(
  items: readonly LayoutInput<T>[],
): boolean {
  return items.some(
    (card) =>
      typeof card.aspectRatio === 'object' ||
      (card.children && hasPixelRatio(card.children)),
  );
}

// Only boards with pixel ratios need an extra measurement. Read the padded
// wrapper's content box so scrollbars, borders and transforms stay out of it.
export function useRootCellSize<T extends object>(
  {
    cellSize,
    collapsedGroupHeight,
    cols,
    gap,
    rowHeight,
    layouts,
    transformScale = 1,
  }: BoardGridProps<T>,
  paddingX: number,
  uniform: boolean,
) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const enabled = useMemo(
    () => !cellSize && !!layouts && hasPixelRatio(layouts),
    [cellSize, layouts],
  );
  useLayoutEffect(() => {
    const node = ref.current;
    const view = node?.ownerDocument.defaultView;
    if (!enabled || !node || !view) return;
    const measure = () =>
      setWidth(
        node.getBoundingClientRect().width / transformScale - paddingX * 2,
      );
    measure();
    if (!view.ResizeObserver) {
      view.addEventListener('resize', measure);
      return () => view.removeEventListener('resize', measure);
    }
    return observeWidth(node, view.ResizeObserver, setWidth);
  }, [enabled, paddingX, transformScale]);

  const size =
    enabled && width > 0
      ? getCellSize({
          collapsedGroupHeight: uniform ? undefined : collapsedGroupHeight,
          cols,
          gap,
          rowHeight,
          width,
        })
      : cellSize;
  return { ref, size };
}
