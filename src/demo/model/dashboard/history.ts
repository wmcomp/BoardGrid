import { historyLimit } from './constant';
import { compactLayout } from './layout';
import type { Card, Dashboard, History } from './types';

function sameName(a: Card['title'], b: Card['title']) {
  return typeof a === 'string' && typeof b === 'string'
    ? a.trim() === b.trim()
    : a === b;
}

function sameCards(a: Card[], b: Card[]): boolean {
  return (
    a.length === b.length &&
    a.every((item, index) => {
      const other = b[index];
      return (
        item.i === other.i &&
        item.x === other.x &&
        item.y === other.y &&
        item.w === other.w &&
        item.h === other.h &&
        !!item.static === !!other.static &&
        sameName(item.title, other.title) &&
        sameName(item.payload?.name, other.payload?.name) &&
        item.payload?.kind === other.payload?.kind &&
        (item.children
          ? !!other.children && sameCards(item.children, other.children)
          : !other.children)
      );
    })
  );
}

// Restored examples can have explicit compact positions and default flags.
// Compare both rendered layouts only when the user requests a reset.
export function sameDashboard(a: Dashboard, b: Dashboard) {
  if (
    a.days !== b.days ||
    !sameName(a.title, b.title) ||
    a.grid.autoGrowGroups !== b.grid.autoGrowGroups ||
    a.grid.autoPlaceOnDrop !== b.grid.autoPlaceOnDrop ||
    a.grid.preventCollision !== b.grid.preventCollision ||
    a.grid.resizable !== b.grid.resizable ||
    a.grid.verticalCompact !== b.grid.verticalCompact ||
    a.grid.virtualize !== b.grid.virtualize
  )
    return false;
  if (a.items === b.items) return true;
  return (
    sameCards(a.items, b.items) &&
    sameCards(compactLayout(a.items), compactLayout(b.items))
  );
}

export function history(
  state: History,
  action: Dashboard | 'undo' | 'redo' | { reset: Dashboard },
): History {
  const { current, past, future } = state;
  if (action === 'undo') {
    if (!past.length) return state;
    return {
      current: past[past.length - 1],
      future: [current, ...future],
      past: past.slice(0, -1),
    };
  }
  if (action === 'redo') {
    if (!future.length) return state;
    return {
      current: future[0],
      future: future.slice(1),
      past: [...past, current],
    };
  }
  if ('reset' in action) return { current: action.reset, future: [], past: [] };
  if (current === action) return state;
  return {
    current: action,
    future: [],
    past: [...past, current].slice(-historyLimit),
  };
}
