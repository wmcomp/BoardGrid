import { afterEach, beforeAll, expect, rs, test } from '@rstest/core';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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
import { groupedExample } from './constant';

const media = Object.assign(new window.EventTarget(), { matches: true });

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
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
  media.matches = true;
  localStorage.removeItem(storageKey);
  rs.restoreAllMocks();
});

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function resizeViewport(compact: boolean) {
  act(() => {
    media.matches = compact;
    media.dispatchEvent(new window.Event('change'));
  });
}

test('group creation distinguishes copies by their current position and keeps the selected ID on resize', () => {
  const items = createLayout<Widget>([widget('orders', 'original')]);
  writeDashboard({ ...example, items });
  render(<DemoRouter />);
  click('Настроить «Заказы»');
  click('Дублировать');
  const copy = readDashboard().dashboard.items[1];
  click('Создать группу');
  const form = within(screen.getByRole('dialog'));
  const choice = (column: number) =>
    form.getByRole('checkbox', {
      name: `Заказы · столбец ${column}, строка 1`,
    });
  expect(choice(1)).not.toBeChecked();
  fireEvent.click(choice(2));
  resizeViewport(false);
  expect(choice(1)).not.toBeChecked();
  expect(choice(4)).toBeChecked();
  fireEvent.click(form.getByRole('button', { name: 'Создать группу' }));
  expect(readDashboard().dashboard.items).toMatchObject([
    { i: 'original' },
    { children: [{ i: copy.i, payload: { name: 'Заказы' } }] },
  ]);
});

test('move destinations distinguish same-named groups at both widths', () => {
  const items = createLayout<Widget>([
    group('first', 'Отчёты'),
    group('second', 'Отчёты'),
    widget('orders', 'orders'),
  ]);
  writeDashboard({ ...example, items });
  render(<DemoRouter />);
  click('Настроить «Заказы»');
  const target = (column: number, row: number) =>
    screen.getByRole('button', {
      name: `В группу «Отчёты» · столбец ${column}, строка ${row}`,
    });
  expect(target(1, 1)).toBeEnabled();
  expect(target(1, 6)).toBeEnabled();
  resizeViewport(false);
  expect(target(1, 1)).toBeEnabled();
  fireEvent.click(target(7, 1));
  expect(readDashboard().dashboard.items).toMatchObject([
    { children: [], i: 'first' },
    { children: [{ i: 'orders' }], i: 'second' },
  ]);
});

test('stacked widgets and groups with matching names are numbered only at matching positions', () => {
  const items = createLayout<Widget>(
    [
      { ...group('a', 'Отчёты'), x: 0, y: 0 },
      { ...group('b', 'Отчёты'), x: 0, y: 0 },
      { ...widget('orders', 'first'), x: 6, y: 0 },
      { ...widget('orders', 'second'), x: 6, y: 0 },
      { ...widget('orders', 'third'), x: 9, y: 0 },
      widget('revenue', 'revenue'),
    ],
    { allowOverlap: true, cols: 12 },
  );
  writeDashboard({
    ...example,
    grid: { ...example.grid, collision: 'overlap' },
    items,
  });
  resizeViewport(false);
  render(<DemoRouter />);
  click('Создать группу');
  const form = within(screen.getByRole('dialog'));
  const choice = (suffix: string) =>
    form.getByRole('checkbox', { name: `Заказы · ${suffix}` });
  expect(choice('столбец 7, строка 1 · №1')).toHaveAttribute('value', 'first');
  expect(choice('столбец 7, строка 1 · №2')).toHaveAttribute('value', 'second');
  expect(choice('столбец 10, строка 1')).toHaveAttribute('value', 'third');
  click('Закрыть');
  click('Настроить «Выручка»');
  click('В группу «Отчёты» · столбец 1, строка 1 · №2');
  expect(readDashboard().dashboard.items[1].children?.[0].i).toBe('revenue');
});

test('collapse survives a width change and a menu transfer reveals the destination', () => {
  const items = createLayout<Widget>([
    group('section', 'Секция'),
    widget('orders', 'orders'),
  ]);
  writeDashboard({ ...example, items });
  const write = rs.spyOn(Storage.prototype, 'setItem');
  render(<DemoRouter />);
  click('Просмотр');
  click('Свернуть группу «Секция»');
  resizeViewport(false);
  click('Редактировать');
  expect(
    screen.getByRole('button', { name: 'Развернуть группу «Секция»' }),
  ).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  expect(write).not.toHaveBeenCalled();

  const settings = 'Настроить «Заказы»';
  click(settings);
  click('В группу «Секция»');
  expect(
    screen.getByRole('button', { name: 'Свернуть группу «Секция»' }),
  ).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: settings })).toHaveFocus();
  expect(readDashboard().dashboard.items).toMatchObject([
    { children: [{ i: 'orders' }], h: 5, i: 'section', y: 0 },
  ]);
});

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

function gridSettings() {
  return within(screen.getByRole('complementary', { name: 'Настройки сетки' }));
}

function toggleGridOption(name: string) {
  fireEvent.click(gridSettings().getByRole('checkbox', { name }));
}

function selectGridOption(name: string, value: string) {
  fireEvent.change(gridSettings().getByRole('combobox', { name }), {
    target: { value },
  });
}

test('space taken by the sidebar can switch layouts without changing the saved board', () => {
  media.matches = false;
  const width = rs
    .spyOn(Element.prototype, 'clientWidth', 'get')
    .mockReturnValue(1200);
  const write = rs.spyOn(Storage.prototype, 'setItem');
  render(<DemoRouter />);
  const columns = () =>
    document
      .querySelector<HTMLElement>('[data-board-grid=""]')
      ?.style.getPropertyValue('--board-columns');
  width.mockReturnValue(760);
  fireEvent.resize(window);
  expect(columns()).toBe('2');
  click('Свернуть настройки сетки');
  width.mockReturnValue(1200);
  fireEvent.resize(window);
  expect(columns()).toBe('12');
  click('Настройки сетки');
  width.mockReturnValue(760);
  fireEvent.resize(window);
  expect(columns()).toBe('2');
  expect(write).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
});

test('the open settings panel follows layout changes, preview and undo at either width', () => {
  render(<DemoRouter />);
  const panel = gridSettings();
  const resize = panel.getByRole('checkbox', { name: 'Изменение размера' });
  const handles = () =>
    screen.queryAllByRole('button', { name: /^Изменить размер/ });
  expect(handles()).toHaveLength(example.items.length);
  fireEvent.click(resize);
  expect(handles()).toHaveLength(0);
  resizeViewport(false);
  expect(resize).toBeVisible();
  expect(resize).not.toBeChecked();
  expect(handles()).toHaveLength(0);
  click('Просмотр');
  expect(
    panel.getByRole('checkbox', { name: 'Только просмотр' }),
  ).toBeChecked();
  expect(resize).toBeDisabled();
  click('Редактировать');
  expect(resize).toBeEnabled();
  click('Отменить');
  expect(resize).toBeChecked();
  expect(handles()).toHaveLength(example.items.length);
  resizeViewport(true);
  click('Повторить');
  expect(resize).not.toBeChecked();
  expect(handles()).toHaveLength(0);
});

test('collision prevention blocks swaps and resizing into another card after reload', () => {
  const items = createLayout<Widget>([
    widget('orders', 'orders'),
    widget('revenue', 'revenue'),
  ]);
  writeDashboard({ ...example, items });
  const page = render(<DemoRouter />);
  selectGridOption('При столкновении', 'prevent');
  page.unmount();
  render(<DemoRouter />);
  function step(name: string) {
    const handle = screen.getByRole('button', { name });
    for (const key of ['Enter', 'ArrowRight', 'Enter'])
      fireEvent.keyDown(handle, { key });
  }
  const move = 'Переместить «Заказы»';
  step(move);
  step('Изменить размер «Заказы» снизу справа');
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  expect(compactLayout(readDashboard().dashboard.items)).toMatchObject([
    { w: 1, x: 0 },
    { w: 1, x: 1 },
  ]);
  selectGridOption('При столкновении', 'push');
  step(move);
  expect(compactLayout(readDashboard().dashboard.items)).toMatchObject([
    { w: 1, x: 1 },
    { w: 1, x: 0 },
  ]);
});

test('menu moves and copies respect collision prevention when a group needs more rows', () => {
  media.matches = false;
  const children = createLayout<Widget>([
    { ...widget('orders', 'orders'), h: 3, w: 6 },
  ]);
  const items = createLayout<Widget>([
    { ...group('section', 'Секция'), children, h: 3, x: 0, y: 0 },
    { ...widget('average', 'below'), x: 0, y: 3 },
    { ...widget('revenue', 'revenue'), x: 6, y: 0 },
  ]);
  writeDashboard({ ...example, items });
  render(<DemoRouter />);
  const destination = () =>
    screen.getByRole('button', { name: /В группу «Секция»/ });
  click('Настроить «Выручка»');
  expect(destination()).toBeEnabled();
  click('Закрыть');
  selectGridOption('При столкновении', 'prevent');
  click('Настроить «Выручка»');
  expect(destination()).toBeDisabled();
  click('Закрыть');
  click('Настроить «Заказы»');
  click('Дублировать');
  expect(readDashboard().dashboard.items).toMatchObject([
    { children: [{ i: 'orders' }], h: 3 },
    { i: 'below', y: 3 },
    { i: 'revenue' },
    { payload: { kind: 'orders' } },
  ]);
});

test('a compact copy uses visible group collisions and preserves both widget sizes', () => {
  const children = createLayout<Widget>([
    {
      ...widget('orders', 'orders'),
      payload: {
        compact: { h: 3, w: 2, x: 0, y: 0 },
        kind: 'orders',
        name: 'Заказы',
      },
    },
  ]);
  const section = {
    ...group('section', 'Секция'),
    children,
    compact: { h: 3, w: 2, x: 0, y: 0 },
  };
  const items = createLayout<Widget>([
    section,
    {
      ...widget('average', 'below'),
      payload: {
        compact: { h: 2, w: 1, x: 0, y: 3 },
        kind: 'average',
        name: 'Средний чек',
      },
    },
  ]);
  writeDashboard({ ...example, items });
  render(<DemoRouter />);
  const duplicate = () => {
    click('Настроить «Заказы»');
    click('Дублировать');
    const { dashboard, status } = readDashboard();
    expect(status).toBe('restored');
    return dashboard.items;
  };
  selectGridOption('При столкновении', 'prevent');
  const blocked = duplicate();
  expect(compactLayout(blocked)).toMatchObject([
    { children: [{ i: 'orders' }], h: 3, i: 'section', y: 0 },
    { i: 'below', y: 3 },
    { h: 3, payload: { kind: 'orders' }, w: 2, y: 5 },
  ]);
  expect(blocked[2]).toMatchObject({ h: 2, w: 3 });
  click('Отменить');
  selectGridOption('При столкновении', 'push');
  const accepted = duplicate();
  expect(compactLayout(accepted)).toMatchObject([
    {
      children: [{ i: 'orders' }, { h: 3, w: 2, y: 3 }],
      h: 6,
      i: 'section',
      y: 0,
    },
    { i: 'below', y: 6 },
  ]);
  expect(accepted[0].children?.[1]).toMatchObject({ h: 2, w: 3, x: 3 });
});

test('a menu move scrolls to the unmounted destination group and restores widget focus', async () => {
  const section = {
    ...group('section', 'Секция'),
    compact: { h: 5, w: 2, x: 0, y: 40 },
  };
  const items = createLayout<Widget>([widget('orders', 'orders'), section]);
  writeDashboard({ ...example, items });
  let offset = 0;
  rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const rows = Number(this.style.getPropertyValue('--board-rows')) || 1;
      return new DOMRect(0, -offset, 600, rows * 79 - 12);
    },
  );
  const scroll = rs.spyOn(window, 'scrollBy').mockImplementation(() => {});
  const page = render(<DemoRouter />);
  const groupNode = () =>
    document.querySelector('[data-board-group="section"]');
  expect(groupNode()).toBeInTheDocument();
  toggleGridOption('Виртуализация');
  expect(groupNode()).toBeNull();
  click('Отменить');
  expect(groupNode()).toBeInTheDocument();
  click('Повторить');
  page.unmount();
  render(<DemoRouter />);
  expect(groupNode()).toBeNull();
  const settings = 'Настроить «Заказы»';
  click(settings);
  click('В группу «Секция»');
  offset = 40 * 79 - 12;
  expect(scroll).toHaveBeenCalledWith({ top: offset });
  fireEvent.scroll(window);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: settings })).toHaveFocus(),
  );
  expect(document.activeElement?.closest('[data-board-group]')).toBe(
    groupNode(),
  );
  click(settings);
  click('Удалить виджет');
  expect(
    screen.getByRole('button', { name: 'Настроить группу «Секция»' }),
  ).toHaveFocus();
});

for (const compact of [false, true]) {
  test(`moving a child grows only the active ${compact ? 'compact' : 'desktop'} group when enabled`, () => {
    writeDashboard(groupedExample);
    media.matches = compact;
    const page = render(<DemoRouter />);
    function moveDown() {
      const button = screen.getByRole('button', {
        name: 'Переместить «Динамика выручки»',
      });
      for (const key of ['Enter', 'ArrowDown', 'Enter'])
        fireEvent.keyDown(button, { key });
    }
    function checkLayout(grown: boolean) {
      const { dashboard, status } = readDashboard();
      expect(status).toBe('restored');
      for (const small of [false, true]) {
        const items = small ? compactLayout(dashboard.items) : dashboard.items;
        const delta = grown && small === compact ? 1 : 0;
        const finance = items.find((item) => item.i === 'finance');
        expect(finance?.h).toBe(6 + delta);
        expect(finance?.children?.find((item) => item.i === 'dynamic')?.y).toBe(
          2 + delta,
        );
        const below = small ? 'channels' : 'recent';
        expect(items.find((item) => item.i === below)?.y).toBe(6 + delta);
      }
    }

    moveDown();
    checkLayout(false);
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
    toggleGridOption('Автоматически увеличивать высоту групп');
    moveDown();
    checkLayout(true);
    click('Отменить');
    checkLayout(false);
    click('Повторить');
    page.unmount();
    render(<DemoRouter />);
    checkLayout(true);
    expect(document.querySelector('[data-board-group="finance"]')).toHaveStyle({
      '--board-card-height': '7',
    });
  });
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
  selectGridOption('Уплотнение', 'vertical');
  checkPositions(true);
  click('Отменить');
  checkPositions(false);
  click('Повторить');
  page.unmount();
  render(<DemoRouter />);
  checkPositions(true);
  expect(screen.getByLabelText('Уплотнение')).toHaveValue('vertical');
});

test('resizing can be re-enabled for a group and its child after a compact move', () => {
  writeOffsetGroup();
  const page = render(<DemoRouter />);
  const handles = () =>
    screen.queryAllByRole('button', { name: /^Изменить размер/ });
  expect(handles()).toHaveLength(3); // Two group handles and one widget handle.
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
  expect(handles()).toHaveLength(3);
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

test('menu moves can reuse the vacated rows when vertical compaction is enabled', () => {
  const section = {
    ...group('section', 'Отчёты'),
    compact: { h: 3, w: 2, x: 0, y: 4 },
    h: 3,
    x: 0,
    y: 4,
  };
  const items = createLayout<Widget>([
    { ...widget('dynamic', 'chart'), x: 0, y: 0 },
    section,
    { ...widget('orders', 'pin'), static: true, x: 0, y: 7 },
  ]);
  writeDashboard({ ...example, items });
  render(<DemoRouter />);
  click('Настроить «Динамика выручки»');
  expect(
    screen.getByRole('button', { name: /В группу «Отчёты»/ }),
  ).toBeDisabled();
  click('Закрыть');
  selectGridOption('Уплотнение', 'vertical');
  click('Настроить «Динамика выручки»');
  click('В группу «Отчёты»');
  expect(compactLayout(readDashboard().dashboard.items)).toMatchObject([
    { children: [{ i: 'chart' }], h: 4, i: 'section', y: 0 },
    { i: 'pin', static: true, y: 7 },
  ]);
});

test('a mobile transfer grows a desktop group in place through undo and redo', () => {
  const items = createLayout<Widget>([
    { ...group('section', 'Отчёты'), h: 3, x: 6, y: 8 },
    { ...widget('dynamic', 'chart'), x: 0, y: 0 },
  ]);
  writeDashboard({ ...example, items });
  render(<DemoRouter />);
  click('Настроить «Динамика выручки»');
  click('В группу «Отчёты»');
  const grown = { children: [{ i: 'chart' }], h: 4, w: 6, x: 6, y: 8 };
  expect(readDashboard().dashboard.items).toMatchObject([grown]);
  click('Отменить');
  expect(readDashboard().dashboard.items[0]).toMatchObject({
    children: [],
    h: 3,
    x: 6,
    y: 8,
  });
  click('Повторить');
  expect(readDashboard().dashboard.items).toMatchObject([grown]);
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
      // A short viewport can reveal the action inside the card separately.
      scrolled =
        this.closest<HTMLElement>('[data-board-card]')?.dataset.boardCard;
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
      expect(document.activeElement).toHaveAttribute('data-card-action', id);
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
