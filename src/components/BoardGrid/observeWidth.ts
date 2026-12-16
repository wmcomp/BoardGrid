type Gutter = {
  width: number;
  apply?: () => void;
};

const gutters = new WeakMap<Element, Gutter>();

// The pointer has already accepted this specific width change and rebased
// its deltas. Keep the starting pixel ratios until the preview ends.
function holdWidth(node: Element, width: number, signal: AbortSignal) {
  const gutter: Gutter = { width };
  gutters.set(node, gutter);
  signal.addEventListener(
    'abort',
    () => {
      if (gutters.get(node) !== gutter) return;
      gutters.delete(node);
      gutter.apply?.();
    },
    { once: true },
  );
}

export function holdGutterWidth(
  grid: Element,
  width: number,
  paddingX: number,
  signal: AbortSignal,
) {
  // BoardGrid observes the padded wrapper's content box. A responsive
  // board observes the container outside that wrapper instead.
  const wrapper = grid.parentElement;
  if (!wrapper) return;
  holdWidth(wrapper, width, signal);
  if (wrapper.parentElement)
    holdWidth(wrapper.parentElement, width + 2 * paddingX, signal);
}

export function observeWidth(
  node: HTMLElement,
  Observer: typeof ResizeObserver,
  report: (width: number) => void,
) {
  const observer = new Observer(([entry]) => {
    if (!entry) return;
    const width = entry.contentRect.width;
    const gutter = gutters.get(node);
    // Account for fractional CSS pixels after removing a transform scale.
    if (gutter && Math.abs(gutter.width - width) < 0.02) {
      gutter.apply = () => report(width);
    } else {
      // Any other resize is external and must still invalidate the gesture.
      gutters.delete(node);
      report(width);
    }
  });
  observer.observe(node);
  return () => {
    gutters.delete(node);
    observer.disconnect();
  };
}
