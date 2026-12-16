import { afterEach, expect, rs, test } from '@rstest/core';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  appendGroups,
  compactCols,
  compactLayout,
  dashboardRowHeight,
  desktopCols,
  example,
  metricKinds,
  readDashboard,
  sameDashboard,
  storageKey,
  writeDashboard,
} from '../src/demo/model/dashboard';
import { DemoRouter } from '../src/demo/route';

afterEach(() => {
  rs.restoreAllMocks();
  localStorage.removeItem(storageKey);
});

test('one batch adds the same 1,000 metrics to both layouts without replacing existing cards', () => {
  const items = appendGroups(example.items, 100, 10);
  const ids = items.flatMap(
    (group) => group.children?.map((item) => item.i) ?? [],
  );
  for (const compact of [false, true]) {
    const before = compact ? compactLayout(example.items) : example.items;
    const layout = compact ? compactLayout(items) : items;
    expect(layout.slice(0, before.length)).toEqual(before);
    const groups = layout.slice(before.length);
    const cols = compact ? compactCols : desktopCols;
    expect(groups).toHaveLength(100);
    expect(
      groups.every(
        (group) => group.w === cols && group.h === (compact ? 10 : 6),
      ),
    ).toBe(true);
    const cards = groups.flatMap((group) => group.children ?? []);
    expect(cards.map((item) => item.i)).toEqual(ids);
    expect(new Set(cards.map((item) => item.i)).size).toBe(1000);
    expect(
      cards.every(
        (item, index) =>
          item.payload?.sample === Math.floor(index / 10) + 1 &&
          item.payload.kind === metricKinds[index % 10] &&
          item.x + item.w <= cols,
      ),
    ).toBe(true);
  }
});

function button(name: string) {
  return screen.getByRole('button', { name });
}

function renderBatch(groups = 100) {
  writeDashboard({
    ...example,
    grid: { ...example.grid, contained: true, overscan: 1, virtualize: true },
    items: appendGroups([], groups, 10),
  });
  const write = rs.spyOn(Storage.prototype, 'setItem');
  const gap = 18;
  rs.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1200);
  rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.dataset.boardGrid !== '') return new DOMRect(0, 0, 1200, 600);
      const port = this.closest<HTMLElement>('[data-virtual-board]');
      const rows = Number(this.style.getPropertyValue('--board-rows'));
      return new DOMRect(
        0,
        -(port?.scrollTop ?? 0),
        1200,
        rows * (dashboardRowHeight + gap) - gap,
      );
    },
  );
  const page = render(<DemoRouter />);
  const port = screen.getByRole('region', { name: 'Группы карточек' });
  const card = () =>
    document
      .querySelector('[data-sample="1"][data-kind="revenue"]')
      ?.closest<HTMLElement>('[data-board-card]');
  const column = () =>
    card()?.style.getPropertyValue('--board-card-position-x');
  const count = () => port.querySelectorAll('[data-sample]').length;
  return { card, column, count, gap, page, port, write };
}

function moveFirstCard(item: HTMLElement | null | undefined) {
  if (!item) throw new Error('The first batch card was not mounted');
  const move = within(item).getByRole('button', {
    name: 'Переместить «Выручка»',
  });
  fireEvent.click(move);
  fireEvent.keyDown(move, { key: 'ArrowRight' });
  fireEvent.keyDown(move, { key: 'Enter' });
}

function gridSettings() {
  const panel = within(
    screen.getByRole('complementary', { name: 'Настройки сетки' }),
  );
  const number = (name: string) => panel.getByRole('spinbutton', { name });
  return {
    add: panel.getByRole('button', { name: 'Добавить группы' }),
    checkbox: (name: string) => panel.getByRole('checkbox', { name }),
    groups: number('Добавить групп'),
    overscan: number('Запас строк'),
    size: number('Виджетов в группе'),
  };
}

test('adding another batch is a separate undo step from live grid changes', () => {
  const before = {
    ...example,
    items: appendGroups(example.items, 1, 2),
    title: 'Продажи',
  };
  writeDashboard(before);
  const page = render(<DemoRouter />);
  const settings = gridSettings();
  expect(settings.size).toBeDisabled();
  expect(settings.add).toBeDisabled();
  fireEvent.change(settings.groups, { target: { value: '2' } });
  expect(settings.size).toHaveValue(10);
  fireEvent.change(settings.size, { target: { value: '3' } });
  expect(sameDashboard(before, readDashboard().dashboard)).toBe(true);
  fireEvent.click(settings.checkbox('Виртуализация'));
  fireEvent.click(settings.checkbox('Прокрутка в блоке'));
  const configured = readDashboard().dashboard;
  expect(configured.grid).toMatchObject({ contained: true, virtualize: true });
  expect(configured.items).toHaveLength(before.items.length);
  fireEvent.click(settings.add);
  fireEvent.click(settings.checkbox('Только просмотр'));
  expect(screen.queryByRole('button', { name: 'Добавить виджет' })).toBeNull();
  expect(settings.add).toBeDisabled();
  fireEvent.click(button('Редактировать'));
  const { dashboard, status } = readDashboard();
  expect(status).toBe('restored');
  expect(dashboard.grid).toMatchObject({ contained: true, virtualize: true });
  const added = dashboard.items.slice(before.items.length);
  expect(added.map((item) => item.title)).toEqual(['Группа 2', 'Группа 3']);
  expect(added.map((item) => item.children?.length)).toEqual([3, 3]);
  expect(
    sameDashboard(before, {
      ...before,
      items: dashboard.items.slice(0, before.items.length),
    }),
  ).toBe(true);
  fireEvent.click(button('Отменить'));
  expect(sameDashboard(configured, readDashboard().dashboard)).toBe(true);
  fireEvent.click(button('Повторить'));
  expect(sameDashboard(dashboard, readDashboard().dashboard)).toBe(true);
  page.unmount();
  render(<DemoRouter />);
  expect(screen.getByRole('heading', { name: before.title })).toBeVisible();
  expect(screen.getByRole('radio', { name: 'В блоке' })).toBeChecked();
  expect(screen.getByRole('spinbutton', { name: 'Группа' })).toHaveAttribute(
    'max',
    '3',
  );
  const applied = gridSettings();
  expect(applied.groups).toHaveValue(0);
  expect(applied.add).toBeDisabled();
  expect(button('Отменить')).toBeDisabled();
});

test('collapsing settings discards unsubmitted groups without reverting live controls', () => {
  const { count, port, write } = renderBatch(4);
  const mounted = count();
  const panel = gridSettings();
  fireEvent.change(panel.groups, { target: { value: '4' } });
  expect(panel.add).toBeEnabled();
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(panel.checkbox('Изменение размера'));
  expect(panel.checkbox('Рост группы при изменении размера')).toBeDisabled();
  expect(port.querySelector('[data-resize]')).toBeNull();
  fireEvent.change(panel.overscan, { target: { value: '5' } });
  fireEvent.click(panel.checkbox('Виртуализация'));
  expect(panel.overscan).toBeDisabled();
  expect(count()).toBe(40);
  expect(count()).toBeGreaterThan(mounted);
  fireEvent.click(button('Свернуть настройки сетки'));
  expect(
    screen.queryByRole('complementary', { name: 'Настройки сетки' }),
  ).toBeNull();
  expect(readDashboard().dashboard.items).toHaveLength(4);
  expect(write).toHaveBeenCalledTimes(3);

  fireEvent.click(button('Настройки сетки'));
  const settings = gridSettings();
  expect(settings.checkbox('Виртуализация')).not.toBeChecked();
  expect(settings.checkbox('Изменение размера')).not.toBeChecked();
  expect(settings.overscan).toHaveValue(5);
  expect(settings.groups).toHaveValue(0);
  fireEvent.click(button('Отменить'));
  expect(settings.checkbox('Виртуализация')).toBeChecked();
  expect(settings.overscan).toBeEnabled();
  fireEvent.click(button('Отменить'));
  expect(settings.overscan).toHaveValue(1);
  expect(count()).toBe(mounted);
  fireEvent.click(button('Отменить'));
  expect(port.querySelector('[data-resize]')).toBeInTheDocument();
  expect(button('Отменить')).toBeDisabled();
});

test('batch inputs accept only whole groups and sizes in the advertised range', () => {
  render(<DemoRouter />);
  const { add, groups, size } = gridSettings();
  for (const value of ['-1', '1.5', '101', '']) {
    fireEvent.change(groups, { target: { value } });
    expect(groups).toBeInvalid();
    fireEvent.click(add);
  }
  fireEvent.change(groups, { target: { value: '100' } });
  expect(groups).toBeValid();
  for (const value of ['0', '1.5', '11', '']) {
    fireEvent.change(size, { target: { value } });
    expect(size).toBeInvalid();
    fireEvent.click(add);
  }
  fireEvent.change(size, { target: { value: '1' } });
  expect(size).toBeValid();
  expect(add).toBeEnabled();
  expect(localStorage.getItem(storageKey)).toBeNull();
  expect(button('Отменить')).toBeDisabled();
});

test('unfinished overscan input is never committed and blur restores the saved value', () => {
  const { write } = renderBatch(4);
  const { overscan } = gridSettings();
  for (const value of ['', '-1', '1.5']) {
    fireEvent.change(overscan, { target: { value } });
    expect(overscan).toBeInvalid();
    expect(readDashboard().dashboard.grid.overscan).toBe(1);
    fireEvent.blur(overscan);
    expect(overscan).toHaveValue(1);
  }
  expect(write).not.toHaveBeenCalled();
  expect(button('Отменить')).toBeDisabled();
  fireEvent.change(overscan, { target: { value: '0' } });
  expect(overscan).toBeValid();
  expect(readDashboard().dashboard.grid.overscan).toBe(0);
  fireEvent.click(button('Отменить'));
  expect(overscan).toHaveValue(1);
});

test('overscan and keyboard edits persist while preview remains local to the page', () => {
  const { card, column, count, port, page } = renderBatch();
  const mounted = count();
  moveFirstCard(card());
  const moved = column();
  expect(Number(moved)).toBeGreaterThan(0);
  const settings = gridSettings();
  fireEvent.change(settings.overscan, { target: { value: '12' } });
  fireEvent.click(settings.checkbox('Только просмотр'));
  expect(settings.checkbox('Изменение размера')).toBeDisabled();
  expect(settings.groups).toBeDisabled();
  expect(settings.size).toBeDisabled();
  expect(settings.add).toBeDisabled();
  expect(port.querySelector('[data-board-drag]')).toBeNull();
  expect(count()).toBeGreaterThan(mounted);
  expect(count()).toBeLessThan(100);
  expect(column()).toBe(moved);
  fireEvent.click(button('Свернуть настройки сетки'));
  fireEvent.click(button('Настройки сетки'));
  const applied = gridSettings();
  expect(applied.checkbox('Только просмотр')).toBeChecked();
  expect(applied.groups).toBeDisabled();
  expect(applied.size).toBeDisabled();
  expect(applied.overscan).toHaveValue(12);
  expect(port.querySelector('[data-board-drag]')).toBeNull();
  expect(column()).toBe(moved);
  page.unmount();
  render(<DemoRouter />);
  expect(column()).toBe(moved);
  expect(card()?.querySelector('[data-board-drag]')).not.toBeNull();
  const restored = gridSettings();
  expect(restored.checkbox('Только просмотр')).not.toBeChecked();
  expect(restored.overscan).toHaveValue(12);
});

test('Tab across read-only metrics reaches the next group toggle without mounting distant groups', () => {
  const { count, port } = renderBatch();
  fireEvent.click(button('Просмотр'));
  const rect = port.getBoundingClientRect();
  rs.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue(
    Object.assign([rect], { item: () => rect }),
  );
  const before = screen.getByRole('button', { name: 'В конец' });
  before.focus();
  const mounted = count();
  expect(fireEvent.keyDown(before, { key: 'Tab' })).toBe(true);
  expect(count()).toBe(mounted);

  const buttons = within(port).getAllByRole('button', {
    name: /^Свернуть группу/,
  });
  buttons[0].focus();
  expect(fireEvent.keyDown(buttons[0], { key: 'Tab' })).toBe(true);
  expect(count()).toBe(mounted);

  const last = buttons[buttons.length - 1];
  last.focus();
  expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(true);
  expect(count()).toBe(mounted + 10);
  fireEvent.keyUp(last, { key: 'Tab' });
  expect(count()).toBe(mounted);
});

test('the group number previews its destination in a mix of named and numbered groups', () => {
  render(<DemoRouter />);
  fireEvent.click(button('Сгруппировать виджеты'));
  const settings = gridSettings();
  fireEvent.click(settings.checkbox('Панель навигации и счётчики'));
  fireEvent.change(settings.groups, { target: { value: '3' } });
  fireEvent.click(settings.add);
  const number = screen.getByRole('spinbutton', { name: 'Группа' });
  const go = button('Перейти');
  expect(number).toHaveValue(5);
  expect(number).toHaveAccessibleDescription('Группа 3');
  expect(go).toHaveTextContent('Группа 3');
  fireEvent.change(number, { target: { value: '1' } });
  expect(go).toHaveAccessibleDescription('Финансы');
  fireEvent.change(number, { target: { value: '1.00000001' } });
  expect(number).toBeInvalid();
  expect(go).toBeDisabled();
});

test('group jumps account for collapsed rows without saving transient state', () => {
  const { gap, port, write } = renderBatch();
  fireEvent.click(button('Просмотр'));
  fireEvent.click(button('Свернуть группу «Группа 1»'));
  fireEvent.click(button('Перейти'));
  fireEvent.scroll(port);
  // One header row and 48 full groups precede group 50.
  expect(port.scrollTop).toBeCloseTo((1 + 48 * 6) * (dashboardRowHeight + gap));
  expect(screen.getByRole('heading', { name: 'Группа 50' })).toBeVisible();
  fireEvent.click(button('В начало'));
  fireEvent.scroll(port);
  expect(button('Развернуть группу «Группа 1»')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  fireEvent.click(button('Развернуть группу «Группа 1»'));
  expect(button('Свернуть группу «Группа 1»')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(write).not.toHaveBeenCalled();
});

test('virtualized groups mount on demand and keep edits through scrolling and undo', async () => {
  const { card, column, count, port } = renderBatch();
  expect(count()).toBeGreaterThanOrEqual(10);
  expect(count()).toBeLessThan(100);
  expect(screen.queryByRole('heading', { name: 'Группа 100' })).toBeNull();
  moveFirstCard(card());
  const moved = column();
  expect(Number(moved)).toBeGreaterThan(0);

  fireEvent.change(screen.getByLabelText('Группа'), {
    target: { value: '100' },
  });
  const go = screen.getByRole('button', { name: 'Перейти' });
  go.focus();
  fireEvent.click(go);
  fireEvent.scroll(port);
  expect(card()).toBeUndefined();
  expect(screen.getByRole('heading', { name: 'Группа 100' })).toBeVisible();
  await waitFor(() => {
    const groups = port.querySelectorAll('[data-board-group]').length;
    expect(document.querySelector('[data-mounted-groups]')?.textContent).toBe(
      String(groups),
    );
    expect(document.querySelector('[data-mounted-widgets]')?.textContent).toBe(
      String(count()),
    );
  });

  fireEvent.click(screen.getByRole('button', { name: 'В начало' }));
  fireEvent.scroll(port);
  expect(column()).toBe(moved);
  fireEvent.click(button('Отменить'));
  expect(column()).toBe('0');
  fireEvent.click(button('Повторить'));
  expect(column()).toBe(moved);
});
