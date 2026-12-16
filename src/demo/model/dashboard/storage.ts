import { createLayout } from '../../../components/BoardGrid';
import { group, widget } from './cards';
import {
  defaultGrid,
  desktopCols,
  kinds,
  maxNameLength,
  periods,
  storageKey,
} from './constant';
import { example } from './examples/constant';
import { collapseRows, compactLayout, position } from './layout';
import type { Card, Dashboard, Position, Widget } from './types';

function validName(name: unknown): name is string {
  return (
    typeof name === 'string' && !!name.trim() && name.length <= maxNameLength
  );
}

function storedPosition(value: Position): Position {
  const { x, y, w, h } = value;
  if (
    ![x, y, w, h].every(Number.isSafeInteger) ||
    x < 0 ||
    y < 0 ||
    w < 1 ||
    h < 1
  ) {
    throw new RangeError('Invalid saved position');
  }
  return position(value);
}

// Restore only known fields. IDs must also be unique across group boundaries.
function restoreCard(item: Card, ids: Set<string>, nested = false): Card {
  const { i, title, children, payload } = item;
  if (!validName(i) || ids.has(i)) throw new RangeError('Invalid saved id');
  if (item.static !== undefined && typeof item.static !== 'boolean')
    throw new RangeError('Invalid saved pin state');
  ids.add(i);
  const geometry = { ...storedPosition(item), static: item.static === true };
  if (children !== undefined) {
    if (
      nested ||
      !Array.isArray(children) ||
      !validName(title) ||
      payload !== undefined
    ) {
      throw new RangeError('Invalid saved group');
    }
    return {
      ...group(i, title),
      ...geometry,
      children: children.map((child) => restoreCard(child, ids, true)),
      compact:
        item.compact === undefined ? undefined : storedPosition(item.compact),
    };
  }
  if (!payload || !kinds.includes(payload.kind) || !validName(payload.name)) {
    throw new RangeError('Invalid widget');
  }
  return {
    ...widget(payload.kind, i),
    ...geometry,
    payload: {
      compact:
        payload.compact === undefined
          ? undefined
          : storedPosition(payload.compact),
      kind: payload.kind,
      name: payload.name,
    },
  };
}

type DashboardRead = {
  status: 'missing' | 'restored' | 'error';
  dashboard: Dashboard;
};

export function readDashboard(
  key = storageKey,
  fallback = example,
): DashboardRead {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { dashboard: fallback, status: 'missing' };
    const { title, days, items, grid = fallback.grid } = JSON.parse(raw);
    if (!validName(title) || !periods.includes(days) || !Array.isArray(items))
      return { dashboard: fallback, status: 'error' };
    const {
      autoGrowGroups = defaultGrid.autoGrowGroups,
      autoPlaceOnDrop,
      preventCollision = defaultGrid.preventCollision,
      resizable,
      verticalCompact,
      virtualize = defaultGrid.virtualize,
    } = grid;
    if (
      typeof autoGrowGroups !== 'boolean' ||
      typeof autoPlaceOnDrop !== 'boolean' ||
      typeof preventCollision !== 'boolean' ||
      typeof resizable !== 'boolean' ||
      typeof verticalCompact !== 'boolean' ||
      typeof virtualize !== 'boolean'
    )
      return { dashboard: fallback, status: 'error' };
    const ids = new Set<string>();
    const cards = items.map((item) => restoreCard(item, ids));
    const restored = verticalCompact
      ? collapseRows(cards)
      : createLayout<Widget>(cards, { cols: desktopCols });
    if (!verticalCompact) compactLayout(restored);
    return {
      dashboard: {
        days,
        grid: {
          autoGrowGroups,
          autoPlaceOnDrop,
          preventCollision,
          resizable,
          verticalCompact,
          virtualize,
        },
        items: restored,
        title,
      },
      status: 'restored',
    };
  } catch {
    return { dashboard: fallback, status: 'error' };
  }
}

export function removeDashboards(keys: string[]): string[] {
  const removed: string[] = [];
  for (const key of keys) {
    try {
      localStorage.removeItem(key);
    } catch {
      break;
    }
    removed.push(key);
  }
  return removed;
}

export function writeDashboard(
  dashboard: Dashboard,
  key = storageKey,
): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(dashboard));
    return true;
  } catch {
    return false;
  }
}
