import { createLayout, type LayoutItem, overlaps } from '../BoardGrid/index.js';
import { packingSearch } from './constant.js';

// A greedy pass cannot fit interlocking rectangles when an earlier card
// needs to leave a gap. Revisit those choices only on small, fixed boards.
export function searchPositions<T extends object>(
  items: LayoutItem<T>[],
  order: number[],
  free: Set<string>,
  cols: number,
  rows: number,
) {
  if (items.length > packingSearch.maxCards) return;
  if (items.reduce((area, item) => area + item.w * item.h, 0) > cols * rows)
    return;

  const placed = items.filter((item) => !free.has(item.i));
  const pending = order.filter((index) => free.has(items[index].i));
  const result = [...items];
  let attempts = 0;

  function place(depth: number): boolean {
    if (depth === pending.length) return true;
    const index = pending[depth];
    const card = { ...items[index] };
    for (card.y = 0; card.y <= rows - card.h; card.y++) {
      for (card.x = 0; card.x <= cols - card.w; card.x++) {
        if (++attempts > packingSearch.maxAttempts) return false;
        const hit = placed.find((other) => overlaps(card, other));
        if (hit) {
          // Every intervening position still intersects this obstacle.
          card.x = hit.x + hit.w - 1;
          continue;
        }
        result[index] = card;
        placed.push(card);
        if (place(depth + 1)) return true;
        placed.pop();
      }
    }
    return false;
  }

  return place(0) ? createLayout(result, { cols, rows }) : undefined;
}
