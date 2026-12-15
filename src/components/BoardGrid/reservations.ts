import { edgeIndex } from './packing.js';
import type { GridBox } from './types.js';

function occupancy(boundaries: Set<number>) {
  const { offsets, add, query } = edgeIndex(boundaries);
  function offset(x: number) {
    const value = offsets.get(x);
    if (value === undefined) throw new RangeError('Unknown column edge');
    return value;
  }
  return {
    reserve: (box: GridBox) =>
      add(offset(box.x), offset(box.x + box.w), box.y + box.h),
    hits: (box: GridBox) => query(offset(box.x), offset(box.x + box.w)) > box.y,
  };
}

// For each priority, check higher-priority cards first, then sweep peers
// in reading order. Three priorities take O(n log n) time and O(n) space.
export function displacedByPriority(groups: readonly (readonly GridBox[])[]) {
  const displaced = new Set<string>();
  const reserved: GridBox[] = [];
  const boundaries = new Set<number>();
  for (const group of groups) {
    for (const item of group) {
      boundaries.add(item.x);
      boundaries.add(item.x + item.w);
    }
  }
  for (const group of groups) {
    if (!group.length) continue;
    if (reserved.length) {
      // A pin can start below the candidate's top. Include every pin
      // starting before the bottom and check how far down it reaches.
      const pins = occupancy(boundaries);
      reserved.sort((a, b) => a.y - b.y);
      const byBottom = [...group].sort((a, b) => a.y + a.h - (b.y + b.h));
      let cursor = 0;
      for (const item of byBottom) {
        while (cursor < reserved.length && reserved[cursor].y < item.y + item.h)
          pins.reserve(reserved[cursor++]);
        if (pins.hits(item)) displaced.add(item.i);
      }
    }

    const peers = occupancy(boundaries);
    const order = [...group].sort((a, b) => a.y - b.y || a.x - b.x);
    for (const item of order) {
      if (displaced.has(item.i)) continue;
      if (peers.hits(item)) displaced.add(item.i);
      else {
        peers.reserve(item);
        reserved.push(item);
      }
    }
  }
  return displaced;
}
