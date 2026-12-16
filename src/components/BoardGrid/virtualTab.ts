import { tabBatchSize } from './constant.js';
import type { LayoutItem } from './types.js';

type TabStop = HTMLElement | SVGElement;
type Run = { start: number; end: number };

export type TabGrid = {
  element: HTMLElement;
  batches: (runs: Run[], backwards: boolean) => Generator<Set<string>>;
  trackLayout: () => () => boolean;
  setExtra: (ids?: Set<string>) => void;
};

export function isGroupRadio(
  node: Element,
  group?: HTMLInputElement,
): node is HTMLInputElement {
  const view = node.ownerDocument.defaultView ?? window;
  return (
    node instanceof view.HTMLInputElement &&
    node.type === 'radio' &&
    !!node.name &&
    (!group ||
      (node.name === group.name &&
        node.form === group.form &&
        node.getRootNode() === group.getRootNode()))
  );
}

function scrollable(node: HTMLElement) {
  const view = node.ownerDocument.defaultView ?? window;
  return (
    (node.scrollHeight > node.clientHeight &&
      ['auto', 'scroll'].includes(view.getComputedStyle(node).overflowY)) ||
    (node.scrollWidth > node.clientWidth &&
      ['auto', 'scroll'].includes(view.getComputedStyle(node).overflowX))
  );
}

function tabStop(
  node: Node,
  backwards: boolean,
  insideCard: boolean,
): TabStop | undefined {
  const view = node.ownerDocument?.defaultView ?? window;
  if (!(node instanceof view.HTMLElement || node instanceof view.SVGElement))
    return;
  if (node.shadowRoot && !node.closest('[inert]')) {
    const nested = findTabStop(node.shadowRoot, backwards);
    if (nested) return nested;
  }
  // Native editing hosts and scrollable regions can take Tab despite
  // reporting a negative tabIndex. An explicit negative value opts out.
  if (node.tabIndex < 0 || node.matches('a:not(:any-link, [tabindex])')) {
    if (!(node instanceof view.HTMLElement) || node.hasAttribute('tabindex'))
      return;
    const editingHost =
      node.isContentEditable && !node.parentElement?.isContentEditable;
    if (!editingHost && !(insideCard && scrollable(node))) return;
  }
  if (
    node.matches(':disabled') ||
    node.closest('[inert]') ||
    !node.getClientRects().length ||
    view.getComputedStyle(node).visibility !== 'visible'
  )
    return;
  if (isGroupRadio(node) && !node.checked) {
    const doc = node.ownerDocument;
    if (
      Array.from(doc.getElementsByName(node.name)).some(
        (other) =>
          isGroupRadio(other, node) &&
          (other.checked || other === doc.activeElement),
      )
    )
      return;
  }
  return node;
}

function findTabStop(root: Element | ShadowRoot, backwards: boolean) {
  const walker = root.ownerDocument.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT,
  );
  let result: TabStop | undefined;
  for (let node: Node | null = root; node; node = walker.nextNode()) {
    const candidate = tabStop(node, backwards, true);
    if (candidate) {
      if (!backwards) return candidate;
      result = candidate;
    }
  }
  return result;
}

// The document sees only the shadow host. Leave Tab to the browser until
// focus has reached the edge of every open shadow tree inside that host.
export function hasShadowTabStop(host: Element, backwards: boolean): boolean {
  const root = host.shadowRoot;
  if (!root) return false;
  const active = root.activeElement;
  if (!active) return !backwards && !!findTabStop(root, false);
  if (hasShadowTabStop(active, backwards)) return true;
  const walker = host.ownerDocument.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT,
  );
  walker.currentNode = active;
  const next = () => (backwards ? walker.previousNode() : walker.nextNode());
  for (let node = next(); node; node = next()) {
    if (tabStop(node, backwards, true)) return true;
  }
  return false;
}

export function batchTarget(
  grid: HTMLElement,
  batch: Set<string>,
  backwards: boolean,
) {
  const cards = Array.from(
    grid.querySelectorAll<HTMLElement>('[data-board-card]'),
  );
  if (backwards) cards.reverse();
  for (const card of cards) {
    const id = card.dataset.boardCard;
    if (
      !id ||
      !batch.has(id) ||
      card.parentElement?.closest('[data-board-grid]') !== grid
    )
      continue;
    const target = findTabStop(card, backwards);
    if (target) return { id, target };
  }
}

// Snapshot missing runs up to the next native control. Probing can replace
// their templates, and one Tab can cross several consecutive virtual grids.
export function tabPlan(
  grids: Map<Element, TabGrid>,
  origin: Element,
  backwards: boolean,
) {
  const doc = origin.ownerDocument;
  const view = doc.defaultView ?? window;
  // showModal() makes the rest of the document inert without setting an
  // [inert] attribute. Let native Tab handle either edge of the dialog.
  const modal = view.CSS?.supports?.('selector(dialog:modal)')
    ? 'dialog:modal'
    : 'dialog[open]';
  const scope = origin.closest(modal) ?? doc.body;
  const walker = doc.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
  walker.currentNode = origin;
  const groups: {
    grid: TabGrid;
    runs: Run[];
    radio?: HTMLInputElement;
    current: () => boolean;
  }[] = [];
  const next = () => (backwards ? walker.previousNode() : walker.nextNode());
  let fallback: TabStop | undefined;
  let radio: HTMLInputElement | undefined;
  for (let node = next(); node; node = next()) {
    fallback = tabStop(
      node,
      backwards,
      node instanceof view.Element && !!node.closest('[data-board-card]'),
    );
    if (fallback) {
      // A mounted unchecked member may precede the selected offscreen one.
      // Only look past consecutive peers inside a board.
      if (
        !isGroupRadio(fallback, radio) ||
        fallback.checked ||
        !fallback.closest('[data-board-card]')
      )
        break;
      radio ??= fallback;
      continue;
    }
    if (
      !(node instanceof view.HTMLTemplateElement) ||
      node.dataset.boardStart === undefined
    )
      continue;
    const element = node.closest('[data-board-grid]');
    const grid = element && grids.get(element);
    if (!grid || !element.getClientRects().length || element.closest('[inert]'))
      continue;
    let group = groups[groups.length - 1];
    if (group?.grid !== grid || group.radio !== radio) {
      group = { current: grid.trackLayout(), grid, radio, runs: [] };
      groups.push(group);
    }
    group.runs.push({
      end: Number(node.dataset.boardEnd),
      start: Number(node.dataset.boardStart),
    });
  }
  function* search() {
    for (const { grid, radio, runs } of groups)
      for (const batch of grid.batches(runs, backwards))
        yield { batch, grid, radio };
  }
  return {
    current: () => groups.every((group) => group.current()),
    fallback: radio ?? fallback,
    search: search(),
  };
}

export function* tabBatches<T extends object>(
  items: readonly LayoutItem<T>[],
  canTab: (item: LayoutItem<T>) => boolean,
  runs: Run[],
  backwards: boolean,
) {
  const step = backwards ? -1 : 1;
  let batch = new Set<string>();
  // A single adjacent widget usually suffices. Probe longer runs in JSX order.
  let limit = 1;
  for (const { start, end } of runs) {
    for (
      let i = backwards ? end - 1 : start;
      i >= start && i < end;
      i += step
    ) {
      const item = items[i];
      if (!item || !canTab(item)) continue;
      batch.add(item.i);
      if (batch.size === limit) {
        yield batch;
        batch = new Set();
        limit = tabBatchSize;
      }
    }
  }
  if (batch.size) yield batch;
}
