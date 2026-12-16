import { scrollEdge } from './constant.js';

function edgeStep(y: number, top: number, bottom: number) {
  if (y < top || y > bottom) return 0;
  const { maxPixels, maxRatio, pixelsPerStep } = scrollEdge;
  const edge = Math.min(maxPixels, (bottom - top) * maxRatio);
  if (y < top + edge) return -Math.ceil((top + edge - y) / pixelsPerStep);
  if (y > bottom - edge) return Math.ceil((y - bottom + edge) / pixelsPerStep);
  return 0;
}

// Only a newly overflowing, otherwise unchanged scrollport may account for
// a narrower grid. offsetWidth - clientWidth alone also counts the borders.
function watchScrollbar(node: HTMLElement) {
  const view = node.ownerDocument.defaultView ?? window;
  const { borderLeftWidth, borderRightWidth } = view.getComputedStyle(node);
  const width = node.offsetWidth;
  const available = node.clientWidth;
  const overflowing = node.scrollHeight > node.clientHeight;
  return () => {
    if (
      overflowing ||
      node.scrollHeight <= node.clientHeight ||
      node.offsetWidth !== width ||
      node.clientWidth >= available
    )
      return 0;
    const style = view.getComputedStyle(node);
    return style.borderLeftWidth === borderLeftWidth &&
      style.borderRightWidth === borderRightWidth
      ? available - node.clientWidth
      : 0;
  };
}

/** Keep hit testing under a stationary pointer while the board scrolls. */
export function autoScroll(
  element: HTMLElement,
  onScroll: (pointer: PointerEvent) => void,
  signal: AbortSignal,
) {
  const doc = element.ownerDocument;
  const view = doc.defaultView ?? window;
  const root = doc.scrollingElement ?? doc.documentElement;
  const containers: HTMLElement[] = [];
  for (
    let node = element.parentElement;
    node && node !== root;
    node = node.parentElement
  ) {
    const style = view.getComputedStyle(node);
    if (/^(auto|scroll|overlay)$/.test(style.overflowY || style.overflow))
      containers.push(node);
  }
  const scrollbars = containers.map(watchScrollbar);
  const { innerWidth, innerHeight } = view;
  const viewport = doc.documentElement.clientWidth;
  const pageOverflowed = root.scrollHeight > innerHeight;
  let previousGutters = 0;
  // A percentage-width board can lose only part of a new gutter and regain
  // it when an overflowing preview retracts over a linked board.
  // clientWidth is rounded, while the grid can have fractional pixels.
  function consumeGutter(widthLoss: number) {
    if (innerWidth !== view.innerWidth || innerHeight !== view.innerHeight)
      return false;
    const pageGutter =
      !pageOverflowed && root.scrollHeight > innerHeight
        ? viewport - doc.documentElement.clientWidth
        : 0;
    const currentGutters = scrollbars.reduce(
      (sum, read) => sum + read(),
      pageGutter,
    );
    const added = currentGutters - previousGutters;
    previousGutters = currentGutters;
    return added * widthLoss > 0 && Math.abs(widthLoss) <= Math.abs(added) + 1;
  }
  // The position in scrolled content changes on reflow, but not on scroll.
  function layoutOrigin(rect: DOMRect) {
    let left = rect.left + root.scrollLeft;
    let top = rect.top + root.scrollTop;
    for (const node of containers) {
      left += node.scrollLeft;
      top += node.scrollTop;
    }
    return { left, top };
  }
  // Try each scrollport from the inside out before falling back to the page.
  const targets = [
    ...containers.filter((node) => node.scrollHeight > node.clientHeight),
    root,
  ];
  // A growing drag preview must not keep extending the scroll range.
  const ranges = targets.map((node) => ({
    max:
      node.scrollHeight -
      (node === root ? view.innerHeight : node.clientHeight),
    node,
  }));
  let pointer: PointerEvent;
  let frame: number | undefined;
  // Element scroll events do not bubble. Capture manual scrolling even
  // outside the edge zone, but only once a drag has actually started.
  function refresh(event: Event) {
    if (!pointer) return;
    const target = event.target;
    // A separate scrollport under the pointer can change the drop target.
    if (target instanceof view.Element && !target.contains(element)) {
      const bounds = target.getBoundingClientRect();
      if (
        pointer.clientX < bounds.left ||
        pointer.clientX > bounds.right ||
        pointer.clientY < bounds.top ||
        pointer.clientY > bounds.bottom
      )
        return;
    }
    onScroll(pointer);
  }
  view.addEventListener('scroll', refresh, true);
  function tick() {
    frame = undefined;
    if (signal.aborted) return;
    for (const { node, max } of ranges) {
      const rect = node === root ? null : node.getBoundingClientRect();
      if (rect && (pointer.clientX < rect.left || pointer.clientX > rect.right))
        continue;
      const dy = edgeStep(
        pointer.clientY,
        Math.max(0, rect?.top ?? 0),
        Math.min(view.innerHeight, rect?.bottom ?? view.innerHeight),
      );
      if (!dy) continue;
      const previous = node.scrollTop;
      // A manual scroll can already be past the original limit as the grid grows.
      if (dy > 0 ? previous >= max : previous <= 0) continue;
      node.scrollTop =
        dy > 0 ? Math.min(max, previous + dy) : Math.max(0, previous + dy);
      if (node.scrollTop !== previous) {
        frame = view.requestAnimationFrame(tick);
        onScroll(pointer);
        return;
      }
    }
  }
  signal.addEventListener(
    'abort',
    () => {
      view.removeEventListener('scroll', refresh, true);
      if (frame !== undefined) view.cancelAnimationFrame(frame);
    },
    { once: true },
  );
  function update(event: PointerEvent) {
    pointer = event;
    if (!signal.aborted && frame === undefined)
      frame = view.requestAnimationFrame(tick);
  }
  return { consumeGutter, layoutOrigin, update };
}
