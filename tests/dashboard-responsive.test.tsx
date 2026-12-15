import { afterEach, beforeAll, expect, rs, test } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createLayout } from '../src/components/BoardGrid';
import {
  compactLayout,
  example,
  group,
  readDashboard,
  storageKey,
  type Widget,
  widget,
  writeDashboard,
} from '../src/demo/model/dashboard';
import { DemoRouter } from '../src/demo/route';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  const media = Object.assign(new window.EventTarget(), { matches: true });
  const original = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => media,
  });
  return () => {
    if (original) Object.defineProperty(window, 'matchMedia', original);
    else Reflect.deleteProperty(window, 'matchMedia');
  };
});

afterEach(() => {
  localStorage.removeItem(storageKey);
  rs.restoreAllMocks();
});

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

test('resize buttons follow widget and group names after creation and renaming', () => {
  writeDashboard({ ...example, items: [] });
  render(<DemoRouter />);
  function resize(label: string) {
    return screen.getByRole('button', {
      name: `Изменить размер ${label} снизу справа`,
    });
  }
  function rename(opener: string, value: string) {
    click(opener);
    fireEvent.change(screen.getByLabelText('Название'), { target: { value } });
    click('Сохранить');
  }

  click('Выбрать первый виджет');
  click('Выручка');
  const widgetHandle = resize('«Выручка»');
  rename('Настроить «Выручка»', 'Доход');
  expect(resize('«Доход»')).toBe(widgetHandle);

  click('Создать группу');
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByRole('checkbox', { name: 'Доход' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Создать группу' }));
  const groupHandle = resize('группы «Группа 1»');
  rename('Настроить группу «Группа 1»', 'Финансы');
  expect(resize('группы «Финансы»')).toBe(groupHandle);
  expect(resize('«Доход»').closest('[data-board-group]')).toContainElement(
    groupHandle,
  );
});

test('deleting a neighbor preserves the initial compact position through undo and reload', () => {
  const page = render(<DemoRouter />);
  function checkPosition() {
    const orders = document.querySelector<HTMLElement>(
      '[data-board-card="orders"]',
    );
    expect(orders?.style.getPropertyValue('--board-card-position-x')).toBe('1');
    expect(orders?.style.getPropertyValue('--board-card-position-y')).toBe('0');
    expect(
      screen.queryByRole('button', { name: 'Переместить «Заказы»' }),
    ).toBeNull();
  }
  click('Настроить «Заказы»');
  click('Закрепить');
  checkPosition();
  click('Настроить «Выручка»');
  click('Удалить виджет');
  checkPosition();
  click('Отменить');
  expect(screen.getByRole('heading', { name: 'Выручка' })).toBeInTheDocument();
  checkPosition();
  click('Повторить');
  page.unmount();
  render(<DemoRouter />);
  expect(screen.queryByRole('heading', { name: 'Выручка' })).toBeNull();
  checkPosition();
});

test('duplicating a resized widget keeps both sizes and allocates independent positions', () => {
  render(<DemoRouter />);
  const handle = screen.getByRole('button', {
    name: 'Изменить размер «Выручка» снизу справа',
  });
  fireEvent.click(handle);
  for (const key of ['ArrowRight', 'ArrowDown', 'Enter']) {
    fireEvent.keyDown(handle, { key });
  }
  click('Настроить «Выручка»');
  click('Дублировать');
  const { dashboard, status } = readDashboard();
  expect(status).toBe('restored');
  const [original, copy] = dashboard.items.filter(
    (item) => item.payload?.kind === 'revenue',
  );
  expect(copy).toMatchObject({ h: original.h, w: original.w });
  expect([copy.x, copy.y]).not.toEqual([original.x, original.y]);
  const small = compactLayout(dashboard.items).filter(
    (item) => item.payload?.kind === 'revenue',
  );
  expect(small).toMatchObject([
    { h: 3, w: 2 },
    { h: 3, w: 2 },
  ]);
  expect(small[1].y).not.toBe(small[0].y);
  click('Отменить');
  expect(screen.getAllByRole('article')).toHaveLength(example.items.length);
});

function writeOffsetGroup(pinned = false) {
  const children = createLayout<Widget>([
    {
      ...widget('orders', 'orders'),
      payload: {
        compact: { h: 2, w: 1, x: 1, y: 2 },
        kind: 'orders',
        name: 'Заказы',
      },
      static: pinned,
      x: 3,
      y: 1,
    },
  ]);
  const section = {
    ...group('section', 'Секция'),
    children,
    compact: { h: 5, w: 2, x: 0, y: 4 },
    x: 6,
    y: 8,
  };
  const items = createLayout<Widget>([section]);
  writeDashboard({ ...example, items });
}

function toggleGridOption(name: string) {
  click('Настройки сетки');
  fireEvent.click(screen.getByRole('checkbox', { name }));
  click('Применить');
}

test('vertical compaction closes gaps above and inside groups on both layouts in one undo step', () => {
  writeOffsetGroup();
  const page = render(<DemoRouter />);
  function checkPositions(packed: boolean) {
    const items = readDashboard().dashboard.items;
    expect(items).toMatchObject([
      { children: [{ x: 3, y: packed ? 0 : 1 }], x: 6, y: packed ? 0 : 8 },
    ]);
    expect(compactLayout(items)).toMatchObject([
      { children: [{ x: 1, y: packed ? 0 : 2 }], x: 0, y: packed ? 0 : 4 },
    ]);
    expect(document.querySelector('[data-board-card="orders"]')).toHaveStyle({
      '--board-card-position-y': packed ? '0' : '2',
    });
  }
  checkPositions(false);
  toggleGridOption('Вертикальное схлопывание');
  checkPositions(true);
  click('Отменить');
  checkPositions(false);
  click('Повторить');
  page.unmount();
  render(<DemoRouter />);
  checkPositions(true);
  click('Настройки сетки');
  expect(screen.getByLabelText('Вертикальное схлопывание')).toBeChecked();
});

test('resizing can be re-enabled for a group and its child after a compact move', () => {
  writeOffsetGroup();
  const page = render(<DemoRouter />);
  const handles = () =>
    screen.queryAllByRole('button', { name: /^Изменить размер/ });
  expect(handles()).toHaveLength(2);
  toggleGridOption('Изменение размера');
  expect(handles()).toHaveLength(0);
  page.unmount();
  render(<DemoRouter />);
  expect(handles()).toHaveLength(0);
  const move = screen.getByRole('button', { name: 'Переместить «Заказы»' });
  fireEvent.click(move);
  fireEvent.keyDown(move, { key: 'ArrowLeft' });
  fireEvent.keyDown(move, { key: 'Enter' });
  expect(
    compactLayout(readDashboard().dashboard.items)[0].children,
  ).toMatchObject([{ i: 'orders', x: 0 }]);
  expect(handles()).toHaveLength(0);
  toggleGridOption('Изменение размера');
  expect(handles()).toHaveLength(2);
});

test('ungrouping on mobile keeps both pinned offsets through undo, redo and reload', () => {
  writeOffsetGroup(true);
  const page = render(<DemoRouter />);
  function checkUngrouped() {
    const { dashboard, status } = readDashboard();
    expect(status).toBe('restored');
    expect(dashboard.items).toMatchObject([
      { i: 'orders', static: true, x: 9, y: 9 },
    ]);
    expect(compactLayout(dashboard.items)).toMatchObject([
      { i: 'orders', static: true, x: 1, y: 6 },
    ]);
    const orders = document.querySelector<HTMLElement>(
      '[data-board-card="orders"]',
    );
    expect(orders?.style.getPropertyValue('--board-card-position-x')).toBe('1');
    expect(orders?.style.getPropertyValue('--board-card-position-y')).toBe('6');
  }
  click('Настроить группу «Секция»');
  click('Разгруппировать');
  checkUngrouped();
  click('Отменить');
  const restored = readDashboard().dashboard.items;
  expect(restored).toMatchObject([
    {
      children: [{ i: 'orders', static: true, x: 3, y: 1 }],
      i: 'section',
      x: 6,
      y: 8,
    },
  ]);
  expect(compactLayout(restored)).toMatchObject([
    {
      children: [{ i: 'orders', static: true, x: 1, y: 2 }],
      i: 'section',
      x: 0,
      y: 4,
    },
  ]);
  click('Повторить');
  checkUngrouped();
  page.unmount();
  render(<DemoRouter />);
  checkUngrouped();
  expect(screen.getByRole('heading', { name: 'Заказы' })).toBeVisible();
});

test('menu and drag both reject a transfer that would move a pinned desktop group', () => {
  const items = createLayout<Widget>([
    { ...group('left', 'Узкая'), h: 3, static: true, w: 4 },
    group('right', 'Свободная'),
    widget('dynamic', 'chart'),
  ]);
  writeDashboard({ ...example, items });
  render(<DemoRouter />);
  click('Настроить «Динамика выручки»');
  expect(
    screen.getByRole('button', { name: /В группу «Узкая»/ }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: /В группу «Свободная»/ }),
  ).toBeEnabled();
  click('Закрыть');

  const root = document.querySelector('[data-board-grid=""]');
  const target = document.querySelector('[data-board-grid="left"]');
  if (!root || !target) throw new Error('Missing grids');
  rs.spyOn(root, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 188, 1388),
  );
  rs.spyOn(target, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 188, 488),
  );
  const hitTest = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => target,
  });
  try {
    const handle = screen.getByRole('button', {
      name: 'Переместить «Динамика выручки»',
    });
    const point = {
      button: 0,
      clientX: 80,
      clientY: 100,
      isPrimary: true,
      pointerId: 1,
    };
    fireEvent.pointerDown(handle, { ...point, clientY: 1050 });
    fireEvent.pointerMove(window, point);
    expect(target).toHaveAttribute('data-board-drop', 'blocked');
    fireEvent.pointerUp(window, point);
    expect(target).not.toHaveAttribute('data-board-drop');
  } finally {
    if (hitTest) Object.defineProperty(document, 'elementFromPoint', hitTest);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  expect(readDashboard().dashboard.items).toMatchObject([
    { children: [], h: 3, static: true, w: 4, x: 0, y: 0 },
    { children: [], x: 4, y: 0 },
    { i: 'chart' },
  ]);
});

test('moving restored IDs with quotes or backslashes scrolls to the exact card', () => {
  const original = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'scrollIntoView',
  );
  let scrolled: string | undefined;
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value(this: HTMLElement) {
      scrolled = this.dataset.boardCard;
    },
  });
  try {
    for (const id of ['orders"', 'orders\\copy']) {
      const items = createLayout<Widget>([
        group('section', 'Секция'),
        widget('orders', id),
      ]);
      writeDashboard({ ...example, items });
      const page = render(<DemoRouter />);
      click('Настроить «Заказы»');
      click('В группу «Секция»');
      expect(scrolled).toBe(id);
      expect(readDashboard().dashboard.items).toMatchObject([
        { children: [{ i: id }], i: 'section' },
      ]);
      click('Настроить «Заказы»');
      click('На дашборд');
      expect(readDashboard().dashboard.items[1].i).toBe(id);
      page.unmount();
    }
  } finally {
    if (original)
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', original);
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  }
});
