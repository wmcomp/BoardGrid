import { afterEach, expect, rs, test } from '@rstest/core';
import {
  createLayout,
  transferItem,
  updateLayout,
} from '../src/components/BoardGrid';
import {
  addWidget,
  availableForGroup,
  type Card,
  compactLayout,
  createDropCheck,
  createGroup,
  example,
  group,
  groupWidgets,
  readDashboard,
  saveCompact,
  saveDesktop,
  storageKey,
  ungroup,
  type Widget,
  widget,
  widgetDestinations,
  writeDashboard,
} from '../src/demo/model/dashboard';
import { groupedExample } from './constant';

afterEach(() => localStorage.removeItem(storageKey));

function initial() {
  return createLayout<Widget>([
    group('left', 'Продажи'),
    group('right', 'Заказы'),
    widget('revenue', 'metric'),
  ]);
}

function reload(items: Card[]) {
  expect(writeDashboard({ ...example, items })).toBe(true);
  return readDashboard().dashboard.items;
}

test('creating a group moves only selected, movable widgets', () => {
  const items = createLayout<Widget>([
    group('existing', 'Группа'),
    { ...widget('revenue', 'fixed'), static: true },
    widget('dynamic', 'chart'),
    widget('orders', 'orders'),
  ]);
  expect(availableForGroup(items).map((item) => item.i)).toEqual([
    'chart',
    'orders',
  ]);
  const grouped = createGroup(
    items,
    'new',
    'Выручка',
    new Set(['existing', 'fixed', 'chart']),
  );
  expect(grouped.map((item) => item.i)).toEqual([
    'existing',
    'fixed',
    'orders',
    'new',
  ]);
  expect(grouped[3].children).toMatchObject([{ i: 'chart', w: 6, x: 0, y: 0 }]);
  expect(items[2].w).toBe(7);
});

test('automatic grouping retains custom compact sizes and assigns local coordinates', () => {
  const compact = compactLayout(example.items);
  const resized = updateLayout(compact, 'revenue', 1, 1, { cols: 2 }, 'se');
  const items = saveCompact(example.items, resized);
  const grouped = reload(groupWidgets(items, example.grid));
  const finance = grouped.find((item) => item.i === 'finance');
  expect(finance?.children?.[0]).toMatchObject({ h: 2, i: 'revenue', w: 3 });
  const small = compactLayout(grouped).find((item) => item.i === 'finance');
  expect(small?.children).toMatchObject([
    { h: 3, i: 'revenue', w: 2, x: 0, y: 0 },
    { i: 'average', y: 3 },
    { i: 'dynamic', y: 5 },
  ]);
});

test('automatic grouping fills the row only for charts at their default width', () => {
  const widths = (items: Card[]) =>
    items.flatMap((group) =>
      (group.children ?? [])
        .filter((child) => child.i === 'dynamic' || child.i === 'sources')
        .map((child) => child.w),
    );
  expect(widths(groupedExample.items)).toEqual([6, 6]);
  const first = updateLayout(
    example.items,
    'sources',
    -1,
    0,
    { cols: 12 },
    'se',
  );
  const resized = updateLayout(first, 'dynamic', -2, 0, { cols: 12 }, 'se');
  const grouped = groupWidgets(resized, example.grid);
  expect(widths(reload(grouped))).toEqual([5, 4]);
});

test('duplicating a widget preserves its custom name, size and parent group', () => {
  const items = createGroup(
    createLayout<Widget>([
      {
        ...widget('orders', 'orders'),
        h: 3,
        payload: { kind: 'orders', name: 'Новые' },
      },
    ]),
    'group',
    'Заказы',
    new Set(['orders']),
  );
  const original = items[0].children?.[0];
  const next = addWidget(items, 'copy', 'orders', original);
  expect(reload(next)[0].children).toMatchObject([
    { i: 'orders' },
    { h: 3, i: 'copy', payload: { kind: 'orders', name: 'Новые' }, w: 3 },
  ]);
  expect(items[0].children).toHaveLength(1);
});

test('a copy that would grow a pinned group on mobile goes to the dashboard', () => {
  const child = createLayout<Widget>([widget('orders', 'orders')])[0];
  const items = createLayout<Widget>([
    { ...group('group', 'Заказы'), children: [child], static: true },
  ]);
  const [small] = compactLayout(items);
  const saved = saveCompact(items, [
    { ...small, children: [{ ...child, h: 3, minW: 1, w: 2 }] },
  ]);
  const next = reload(
    addWidget(saved, 'copy', 'orders', saved[0].children?.[0]),
  );
  expect(next[0].children).toHaveLength(1);
  expect(next[1]).toMatchObject({ h: 2, i: 'copy', w: 3 });
  expect(compactLayout(next)).toMatchObject([
    { h: 5, static: true, x: 0, y: 0 },
    { h: 3, i: 'copy', w: 2, y: 5 },
  ]);
});

test('a desktop transfer persists inside a group with independent child positions', () => {
  const items = initial();
  const [left, right, card] = items;
  const grouped = saveDesktop(items, [
    { ...left, children: [{ ...card, x: 3, y: 2 }] },
    right,
  ]);
  const restored = reload(grouped);
  expect(restored).toHaveLength(2);
  expect(restored[0]).toMatchObject({
    children: [{ i: 'metric', x: 3, y: 2 }],
    title: 'Продажи',
  });
  const [mobileLeft, mobileRight] = compactLayout(restored);
  expect(mobileLeft).toMatchObject({
    children: [{ i: 'metric', w: 1, x: 0, y: 0 }],
    h: 5,
    minH: 3,
    minW: 2,
    w: 2,
  });
  expect(mobileRight.children).toEqual([]);
});

test('a compact group transfer and return to the dashboard preserve membership across widths', () => {
  const [left, right, card] = initial();
  const items = [{ ...left, children: [{ ...card, x: 3, y: 0 }] }, right];
  const [a, b] = compactLayout(items);
  const child = a.children?.[0];
  if (!child) throw new Error('Expected a grouped widget');
  const moved = reload(
    saveCompact(items, [
      { ...a, children: [] },
      { ...b, children: [{ ...child, x: 1, y: 2 }] },
    ]),
  );
  expect(moved[0].children).toEqual([]);
  expect(moved[1]).toMatchObject({
    children: [{ i: 'metric', w: 3, x: 0, y: 0 }],
    x: 6,
    y: 0,
  });
  const compact = compactLayout(moved);
  expect(compact[1].children).toMatchObject([
    { i: 'metric', w: 1, x: 1, y: 2 },
  ]);
  const ungrouped = reload(
    saveCompact(moved, [
      compact[0],
      { ...compact[1], children: [] },
      { ...child, x: 1, y: 11 },
    ]),
  );
  expect(ungrouped[1].children).toEqual([]);
  expect(ungrouped[2]).toMatchObject({ i: 'metric', w: 3, y: 5 });
  expect(compactLayout(ungrouped)[2]).toMatchObject({ x: 1, y: 11 });
});

test('a desktop transfer preserves a compact group offset unless growth reaches another card', () => {
  const section = {
    ...group('section', 'Отчёты'),
    compact: { h: 3, w: 2, x: 0, y: 8 },
  };
  for (const y of [11, 12]) {
    const items = createLayout<Widget>([
      section,
      widget('dynamic', 'chart'),
      {
        ...widget('orders', 'orders'),
        payload: {
          compact: { h: 2, w: 1, x: 0, y },
          kind: 'orders',
          name: 'Заказы',
        },
      },
    ]);
    const moved = transferItem(items, 'chart', {
      autoPlace: true,
      to: ['section'],
    });
    const saved = reload(saveDesktop(items, moved));
    expect(compactLayout(saved)).toMatchObject([
      { children: [{ i: 'chart' }], h: 4, x: 0, y: y === 11 ? 0 : 8 },
      { i: 'orders', x: 0, y },
    ]);
  }
});

test('a growing group at the desktop edge gets a new position only if it no longer fits', () => {
  for (const x of [7, 8]) {
    const items = createLayout<Widget>([
      { ...group('section', 'Отчёты'), w: 4, x, y: 8 },
      widget('dynamic', 'chart'),
    ]);
    const moved = transferItem(compactLayout(items), 'chart', {
      autoPlace: true,
      cols: 2,
      to: ['section'],
    });
    expect(reload(saveCompact(items, moved))).toMatchObject([
      {
        children: [{ i: 'chart' }],
        w: 5,
        ...(x === 7 ? { x: 7, y: 8 } : { x: 0, y: 0 }),
      },
    ]);
  }
});

test('a compact transfer expands a desktop group to fit a wide chart without overlapping its neighbor', () => {
  const items = createLayout<Widget>([
    { ...group('left', 'А'), h: 3, w: 4 },
    { ...group('right', 'Б'), static: true },
    widget('dynamic', 'chart'),
  ]);
  const [a, b, chart] = compactLayout(items);
  const next = reload(
    saveCompact(items, [{ ...a, children: [{ ...chart, x: 0, y: 0 }] }, b]),
  );
  expect(next[0]).toMatchObject({
    children: [{ i: 'chart', w: 5 }],
    h: 4,
    w: 5,
    y: 5,
  });
  expect(next[1]).toMatchObject({ static: true, x: 4, y: 0 });
  expect(compactLayout(next)[0]).toMatchObject({ h: 5, w: 2, y: 0 });
});

test('ungrouping on either screen uses the parent offset on both screens', () => {
  const [left, , card] = initial();
  const child: Card = {
    ...card,
    payload: {
      compact: { h: 2, w: 1, x: 1, y: 2 },
      kind: 'revenue',
      name: 'Выручка',
    },
    static: true,
    x: 3,
    y: 1,
  };
  const items = [
    {
      ...left,
      children: [child],
      compact: { h: 5, w: 2, x: 0, y: 4 },
      x: 6,
      y: 8,
    },
  ];
  for (const next of [
    saveDesktop(items, ungroup(items, left.i)),
    saveCompact(items, ungroup(compactLayout(items), left.i)),
  ]) {
    const restored = reload(next);
    expect(restored).toMatchObject([
      { h: 2, i: 'metric', static: true, w: 3, x: 9, y: 9 },
    ]);
    expect(compactLayout(restored)).toMatchObject([
      { h: 2, i: 'metric', static: true, w: 1, x: 1, y: 6 },
    ]);
  }
});

test('rejects an overflowing saved compact group and still sizes legacy groups', () => {
  const [left, , card] = initial();
  const child: Card = {
    ...card,
    payload: {
      compact: { h: 2, w: 1, x: 0, y: 2 },
      kind: 'orders',
      name: 'Заказы',
    },
    x: 0,
    y: 0,
  };
  const owner = { ...left, children: [child], static: true };
  const compact = { h: 3, w: 2, x: 0, y: 8 };
  writeDashboard({ ...example, items: [{ ...owner, compact }] });
  expect(readDashboard().status).toBe('error');
  writeDashboard({
    ...example,
    items: [{ ...owner, compact: { ...compact, h: 4 } }],
  });
  expect(readDashboard().status).toBe('restored');

  localStorage.setItem(
    storageKey,
    JSON.stringify(groupedExample, (key, value) =>
      key === 'compact' ? undefined : value,
    ),
  );
  const legacy = readDashboard();
  expect(legacy.status).toBe('restored');
  expect(compactLayout(legacy.dashboard.items)[0]).toMatchObject({
    h: 6,
    i: 'finance',
    w: 2,
  });
});

test('the menu checks only pinned destinations against the other layout', () => {
  const chart = (i: string) =>
    createLayout<Widget>([{ ...widget('dynamic', i), w: 6 }], { cols: 6 });
  const moving = chart('moving');
  const items = createLayout<Widget>([
    { ...group('source', 'Источник'), children: moving, static: true },
    ...Array.from({ length: 20 }, (_, i) => group(String(i), 'Группа')),
    {
      ...group('full', 'Занята на телефоне'),
      children: chart('existing'),
      h: 8,
      static: true,
    },
    { ...group('free', 'Свободная'), static: true },
  ]);
  const canDrop = rs.fn(createDropCheck(items, false));
  const choices = widgetDestinations(items, moving[0], 12, canDrop);
  expect(canDrop).toHaveBeenCalledTimes(2);
  expect(choices.filter(({ disabled }) => disabled)).toMatchObject([
    { target: { i: 'full' } },
  ]);
  for (const { disabled, next } of choices) {
    expect(next).not.toBe(items);
    expect(disabled).toBe(saveDesktop(items, next) === items);
  }
});

test('a transfer cannot expand a pinned group on the inactive screen size', () => {
  const items = createLayout<Widget>([
    { ...group('left', 'А'), h: 3, static: true, w: 4 },
    group('right', 'Б'),
    widget('dynamic', 'chart'),
    widget('orders', 'metric'),
  ]);
  const small = compactLayout(items);
  const options = { autoPlace: true, cols: 2, to: ['left'] };
  const moved = transferItem(small, 'chart', options);
  expect(moved).not.toBe(small);
  expect(saveCompact(items, moved)).toBe(items);
  const accepted = transferItem(small, 'metric', options);
  const saved = saveCompact(items, accepted);
  expect(saved[0]).toMatchObject({
    children: [{ i: 'metric' }],
    h: 3,
    static: true,
    w: 4,
    x: 0,
    y: 0,
  });

  const desktop = createLayout<Widget>([
    { ...group('group', 'А'), h: 8, static: true },
    { ...widget('dynamic', 'first'), w: 6 },
    { ...widget('dynamic', 'second'), w: 6 },
  ]);
  const toGroup = { autoPlace: true, to: ['group'] };
  const first = saveDesktop(desktop, transferItem(desktop, 'first', toGroup));
  const second = transferItem(first, 'second', toGroup);
  expect(second[0].children).toHaveLength(2);
  expect(saveDesktop(first, second)).toBe(first);
});

test('moving a whole group changes only its geometry on the active width', () => {
  const [left, right, card] = initial();
  const old = [{ ...left, children: [{ ...card, x: 0, y: 2 }] }, right];
  const [a, b] = compactLayout(old);
  const moved = reload(saveCompact(old, [{ ...a, y: 12 }, b]));
  expect(moved[0]).toMatchObject({
    children: [{ i: 'metric', y: 2 }],
    x: 0,
    y: 0,
  });
  const next = reload(
    saveDesktop(moved, [{ ...moved[0], x: 3, y: 7 }, moved[1]]),
  );
  expect(next[0]).toMatchObject({
    children: [{ i: 'metric', y: 2 }],
    x: 3,
    y: 7,
  });
  expect(compactLayout(next)[0]).toMatchObject({
    children: [{ i: 'metric', y: 0 }],
    y: 12,
  });
});

test('restoration rejects invalid pin flags instead of silently unlocking groups or children', () => {
  const [group, ...others] = groupedExample.items;
  for (const entry of [
    { ...group, static: 'true' },
    {
      ...group,
      children: group.children?.map((item) => ({ ...item, static: 1 })),
    },
  ]) {
    const saved = JSON.stringify({
      ...groupedExample,
      items: [entry, ...others],
    });
    localStorage.setItem(storageKey, saved);
    expect(readDashboard().status).toBe('error');
    expect(localStorage.getItem(storageKey)).toBe(saved);
  }
});

test('restores legacy dashboards and rejects duplicate IDs, nested groups and invalid children', () => {
  expect(reload(example.items).map((item) => item.i)).toEqual(
    example.items.map((item) => item.i),
  );
  const [left, right, card] = initial();
  const child = { ...card, x: 0, y: 0 };
  for (const invalid of [
    [{ ...left, children: [child] }, card],
    [
      { ...left, children: [child] },
      { ...right, children: [child] },
    ],
    [{ ...left, children: [{ ...right, x: 0, y: 0 }] }],
    [{ ...left, children: [{ ...child, x: -1 }] }],
    [{ ...left, title: '  ' }],
  ]) {
    expect(reload(invalid)).toBe(example.items);
  }
});
