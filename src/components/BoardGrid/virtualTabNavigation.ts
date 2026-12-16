import { flushSync } from 'react-dom';
import { tabFrameBudget } from './constant.js';
import {
  batchTarget,
  hasShadowTabStop,
  isGroupRadio,
  type TabGrid,
  tabPlan,
} from './virtualTab.js';

// One search per document so crossing two boards does not start competing
// asynchronous focus changes.
const documents = new WeakMap<Document, ReturnType<typeof navigation>>();

// Moving focus within a shadow tree need not send focusin to the document.
function deepestFocus(element: Element | null): Element | null {
  while (element?.shadowRoot?.activeElement)
    element = element.shadowRoot.activeElement;
  return element;
}

function navigation(doc: Document) {
  const view = doc.defaultView ?? window;
  const grids = new Map<Element, TabGrid>();
  let clicked: Element | undefined;
  let extra: TabGrid | undefined;
  let frame: number | undefined;
  let exhausted: { origin: Element; backwards: boolean } | undefined;
  const clear = () => {
    extra?.setExtra();
    extra = undefined;
  };
  const cancel = () => {
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    frame = undefined;
    exhausted = undefined;
    clicked = undefined;
    clear();
  };
  const pointer = (event: PointerEvent) => {
    cancel();
    // Clicking blank space leaves activeElement on body, but the browser
    // starts sequential navigation at the clicked element.
    if (event.target instanceof view.Element) clicked = event.target;
  };
  const release = () => {
    if (frame === undefined) clear();
  };
  const tab = (event: KeyboardEvent) => {
    // Pressing Shift before a reverse Tab does not move the starting point.
    if (event.key === 'Shift') return;
    if (frame !== undefined && event.key === 'Tab' && event.repeat) {
      event.preventDefault();
      return;
    }
    const backwards = event.shiftKey;
    const focused = doc.activeElement;
    const origin =
      focused === doc.body && clicked?.isConnected
        ? clicked
        : (focused ?? doc.body);
    const atBoundary =
      exhausted?.origin === origin && exhausted.backwards === backwards;
    cancel();
    if (
      event.key !== 'Tab' ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      atBoundary ||
      hasShadowTabStop(origin, backwards)
    )
      return;

    let plan = tabPlan(grids, origin, backwards);
    let job = plan.search.next();
    // Keep the first unchecked radio in case the group has no selection.
    // Probe the other members in ordinary batches, pinning at most one card.
    let firstRadio: { target: HTMLInputElement; id?: string } | undefined;
    const probe = () => {
      if (job.done) return;
      const { batch, grid, radio } = job.value;
      if (firstRadio && extra !== grid) return firstRadio.target;
      if (radio) firstRadio ??= { target: radio };
      if (extra !== grid) clear();
      extra = grid;
      const ids = firstRadio?.id ? new Set([...batch, firstRadio.id]) : batch;
      flushSync(() => grid.setExtra(ids));
      const match = batchTarget(grid.element, batch, backwards);
      if (match) {
        const { id, target } = match;
        if (!isGroupRadio(target, firstRadio?.target))
          return firstRadio?.target ?? target;
        if (target.checked) return target;
        firstRadio ??= { id, target };
      }
      job = plan.search.next();
      if (job.done) return firstRadio?.target;
    };

    // Let the browser choose the next control, including nested controls.
    // Never synchronously render an unbounded number of widgets.
    for (let i = 0; i < 2 && !job.done; i++) {
      const target = probe();
      if (!target) continue;
      // WebKit can focus a newly mounted input without revealing it. Give
      // native Tab a frame to scroll and respect any intervening focus change.
      view.requestAnimationFrame(() => {
        if (
          event.defaultPrevented ||
          deepestFocus(doc.activeElement) !== target
        )
          return;
        const { top, bottom } = target.getBoundingClientRect();
        if (top < 0 || bottom > view.innerHeight)
          target.scrollIntoView({ block: 'center', inline: 'nearest' });
      });
      return;
    }
    if (job.done) {
      clear();
      return;
    }
    event.preventDefault();
    const startFocus = deepestFocus(focused);
    const resume = () => {
      if (deepestFocus(doc.activeElement) !== startFocus) return cancel();
      // A different layout invalidates both the saved indices and the next
      // native control. Restore the templates before walking the DOM again.
      if (!plan.current()) {
        flushSync(clear);
        firstRadio = undefined;
        plan = tabPlan(grids, origin, backwards);
        job = plan.search.next();
      }
      const start = view.performance.now();
      do {
        const target = probe();
        if (frame === undefined) return;
        if (target || job.done) {
          frame = undefined;
          const next = target ?? plan.fallback;
          if (next?.isConnected) next.focus();
          // Only native Tab can leave the document. After an empty search
          // let the next key through instead of starting the same search.
          else exhausted = { backwards, origin: focused ?? doc.body };
          clear();
          return;
        }
      } while (view.performance.now() - start < tabFrameBudget);
      frame = view.requestAnimationFrame(resume);
    };
    frame = view.requestAnimationFrame(resume);
  };

  doc.addEventListener('keydown', tab);
  doc.addEventListener('keyup', release);
  // Let the grid pin the focused card before releasing its temporary mount.
  doc.addEventListener('focusin', cancel);
  doc.addEventListener('pointerdown', pointer, true);
  doc.addEventListener('wheel', cancel, { capture: true, passive: true });
  view.addEventListener('blur', cancel);
  return (grid: TabGrid) => {
    grids.set(grid.element, grid);
    return () => {
      cancel();
      grids.delete(grid.element);
      if (grids.size) return;
      doc.removeEventListener('keydown', tab);
      doc.removeEventListener('keyup', release);
      doc.removeEventListener('focusin', cancel);
      doc.removeEventListener('pointerdown', pointer, true);
      doc.removeEventListener('wheel', cancel, true);
      view.removeEventListener('blur', cancel);
      documents.delete(doc);
    };
  };
}

export function registerTabGrid(grid: TabGrid) {
  const doc = grid.element.ownerDocument;
  let register = documents.get(doc);
  if (!register) {
    register = navigation(doc);
    documents.set(doc, register);
  }
  return register(grid);
}
