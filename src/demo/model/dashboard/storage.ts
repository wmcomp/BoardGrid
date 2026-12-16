import { createLayout } from '../../../components/BoardGrid';
import { defaultGrid, gridKeys } from '../grid';
import { group, widget } from './cards';
import {
  desktopCols,
  kinds,
  maxNameLength,
  periods,
  requiredGridKeys,
  storageKey,
} from './constant';
import { example } from './examples/constant';
import { applyPolicy, compactLayout, position } from './layout';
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
  if (
    !payload ||
    !kinds.includes(payload.kind) ||
    !validName(payload.name) ||
    (payload.sample !== undefined &&
      (!Number.isSafeInteger(payload.sample) || payload.sample < 1))
  ) {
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
      sample: payload.sample,
    },
  };
}

function restoreGrid(saved: Record<string, unknown>): Dashboard['grid'] {
  const grid = { ...defaultGrid };
  const { verticalCompact, preventCollision } = saved;
  if (
    (verticalCompact !== undefined && typeof verticalCompact !== 'boolean') ||
    (preventCollision !== undefined && typeof preventCollision !== 'boolean')
  )
    throw new RangeError('Invalid saved grid option');
  // The original format required verticalCompact but added preventCollision later.
  if (saved.packing === undefined && verticalCompact !== undefined) {
    saved = {
      collision: preventCollision ? 'prevent' : 'push',
      packing: verticalCompact ? 'vertical' : 'none',
      ...saved,
    };
  }
  for (const key of gridKeys) {
    const value = saved[key];
    if (value === undefined && !requiredGridKeys.includes(key)) continue;
    switch (key) {
      case 'packing':
        if (
          value !== 'none' &&
          value !== 'vertical' &&
          value !== 'horizontal' &&
          value !== 'wrap'
        )
          throw new RangeError('Invalid saved packing');
        grid[key] = value;
        break;
      case 'collision':
        if (value !== 'push' && value !== 'prevent' && value !== 'overlap')
          throw new RangeError('Invalid saved collision policy');
        grid[key] = value;
        break;
      case 'overscan':
        if (
          typeof value !== 'number' ||
          !Number.isSafeInteger(value) ||
          value < 0
        )
          throw new RangeError('Invalid saved overscan');
        grid[key] = value;
        break;
      default:
        if (typeof value !== 'boolean')
          throw new RangeError('Invalid saved grid option');
        grid[key] = value;
    }
  }
  return grid;
}

type DashboardRead = {
  status: 'missing' | 'restored' | 'error';
  dashboard: Dashboard;
};

export function readDashboard(): DashboardRead {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return { dashboard: example, status: 'missing' };
    const {
      title,
      days,
      items,
      grid: savedGrid = example.grid,
    } = JSON.parse(raw);
    if (!validName(title) || !periods.includes(days) || !Array.isArray(items))
      return { dashboard: example, status: 'error' };
    const grid = restoreGrid(savedGrid);
    const ids = new Set<string>();
    const cards = items.map((item) => restoreCard(item, ids));
    const desktop = createLayout<Widget>(cards, {
      allowOverlap: grid.collision === 'overlap',
      cols: desktopCols,
    });
    const restored = applyPolicy(desktop, grid, grid);
    // Unpacked layouts still need their saved compact positions checked.
    if (restored === desktop) compactLayout(restored, grid);
    return {
      dashboard: { days, grid, items: restored, title },
      status: 'restored',
    };
  } catch {
    return { dashboard: example, status: 'error' };
  }
}

export function removeDashboard(): boolean {
  try {
    localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

export function writeDashboard(dashboard: Dashboard): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(dashboard));
    return true;
  } catch {
    return false;
  }
}
