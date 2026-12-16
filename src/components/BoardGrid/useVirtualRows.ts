import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { defaultOverscan } from './constant.js';
import type { RowProjection } from './displayRows.js';
import { rowStep } from './measures.js';
import type { Presentation } from './props.js';
import type { LayoutItem } from './types.js';
import { useVirtualFocus } from './useVirtualFocus.js';

export function useVirtualRows<T extends object>(
  ref: RefObject<HTMLDivElement | null> | null,
  {
    virtualize,
    rows,
    gap,
    scale,
    activeId,
    canTab,
    items,
    projection,
  }: {
    virtualize: Presentation<T>['virtualize'];
    rows: number;
    gap: number;
    scale: number;
    activeId?: string;
    canTab: (item: LayoutItem<T>) => boolean;
    items: LayoutItem<T>[];
    projection?: RowProjection<T>;
  },
) {
  const enabled = !!ref && !!virtualize;
  const overscan =
    typeof virtualize === 'object'
      ? (virtualize.overscan ?? defaultOverscan)
      : defaultOverscan;
  if (!Number.isSafeInteger(overscan) || overscan < 0)
    throw new RangeError('Invalid virtual grid overscan');

  // Only a virtual first render needs a deterministic SSR/hydration window.
  // When switching on at runtime keep existing widgets until we measure.
  const [range, setRange] = useState(
    enabled ? { end: 1, first: 0 } : undefined,
  );
  const pinned = useVirtualFocus(ref, enabled, items, canTab);
  const refreshEdges = useRef<() => void>(undefined);

  useLayoutEffect(() => {
    // React moves the markers after a scroll. If the panel moves again
    // before the next paint, both the old and new markers can be outside
    // the viewport. Request a fresh initial observation for the new rows.
    if (range) refreshEdges.current?.();
  }, [range]);

  useLayoutEffect(() => {
    const grid = ref?.current;
    if (!enabled) {
      setRange(undefined);
      return;
    }
    if (!grid) return;
    const view = grid.ownerDocument.defaultView;
    if (!view) return;
    const ancestors: HTMLElement[] = [];
    for (
      let node = grid.parentElement;
      node && node !== grid.ownerDocument.scrollingElement;
      node = node.parentElement
    ) {
      ancestors.push(node);
    }
    const measure = () => {
      const rect = grid.getBoundingClientRect();
      if (!rect.height) return;
      const step = rowStep(
        rect.height,
        projection?.offset(rows) ?? rows,
        gap,
        scale,
        gap ? view.getComputedStyle(grid) : undefined,
      );
      if (!(step > 0)) return;
      let top = 0;
      let bottom = view.innerHeight;
      let containingBlock: Element | null = null;
      for (const clip of ancestors) {
        if (containingBlock && clip !== containingBlock) continue;
        const style: CSSStyleDeclaration = view.getComputedStyle(clip);
        // Overflow clips an out-of-flow panel at its containing block and
        // above, but not at the intervening static wrappers.
        const outOfFlow =
          style.position === 'absolute' || style.position === 'fixed';
        containingBlock = outOfFlow ? clip.offsetParent : null;
        // When html has visible overflow, the body's overflow applies to
        // the viewport, even if the body has no in-flow content of its own.
        if (
          clip === grid.ownerDocument.body &&
          view.getComputedStyle(grid.ownerDocument.documentElement)
            .overflowY === 'visible'
        )
          break;
        // A responsive panel can switch between local and page scrolling
        // without remounting the grid or changing the size of the grid itself.
        if (style.overflowY && style.overflowY !== 'visible') {
          const box = clip.getBoundingClientRect();
          const zoom = clip.offsetHeight ? box.height / clip.offsetHeight : 1;
          const start = box.top + clip.clientTop * zoom;
          top = Math.max(top, start);
          bottom = Math.min(bottom, start + clip.clientHeight * zoom);
        }
        if (outOfFlow && !containingBlock) break;
      }
      const rowAt = (position: number) => {
        const offset = (position - rect.top) / step;
        return projection?.rowAt(offset) ?? offset;
      };
      const first = Math.floor(rowAt(top));
      // A scrolled panel can be entirely outside its own ancestor. There
      // is no window to overscan, including for groups spanning both edges.
      const end = bottom > top ? Math.ceil(rowAt(bottom)) : first;
      setRange((old) =>
        old?.first === first && old.end === end ? old : { end, first },
      );
    };
    const scroll = (event: Event) => {
      if (event.target instanceof view.Element && !event.target.contains(grid))
        return;
      measure();
    };
    measure();
    const observer =
      typeof view.ResizeObserver === 'undefined'
        ? null
        : new view.ResizeObserver(measure);
    observer?.observe(grid);
    for (const ancestor of ancestors) observer?.observe(ancestor);
    // Watch both sides of each boundary. At an exact row boundary the
    // current row can stay fully visible as its neighbour enters. A positive
    // threshold distinguishes touching the viewport from entering it, even
    // when horizontal clipping keeps the intersection ratio below one.
    const intersection =
      typeof view.IntersectionObserver === 'undefined'
        ? null
        : new view.IntersectionObserver(measure, { threshold: Number.EPSILON });
    if (intersection) {
      intersection.observe(grid);
      const edges = Array.from(
        grid.querySelectorAll(':scope > [data-board-edge]'),
      );
      for (const edge of edges) intersection.observe(edge);
      refreshEdges.current = () => {
        for (const edge of edges) {
          intersection.unobserve(edge);
          intersection.observe(edge);
        }
      };
    }
    view.addEventListener('scroll', scroll, true);
    view.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      intersection?.disconnect();
      refreshEdges.current = undefined;
      view.removeEventListener('scroll', scroll, true);
      view.removeEventListener('resize', measure);
    };
  }, [enabled, ref, rows, gap, scale, projection]);

  const edge = (row: number) => Math.max(0, Math.min(rows - 1, row));
  const { first, end } = range ?? { end: 1, first: 0 };
  // Map the two window boundaries once, without cloning every offscreen item.
  const start = projection?.layoutRow(first - overscan) ?? first - overscan;
  const stop = projection?.layoutRow(end + overscan) ?? end + overscan;
  return {
    edges: enabled
      ? {
          after: edge(end),
          before: edge(first - 1),
          first: edge(first),
          last: edge(end - 1),
        }
      : null,
    visible:
      enabled && range
        ? (item: LayoutItem<T>) =>
            item.i === activeId ||
            pinned(item.i) ||
            (first < end &&
              item.y < stop &&
              item.y + (projection?.height(item) ?? item.h) > start)
        : null,
  };
}
