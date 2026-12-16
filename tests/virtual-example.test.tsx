import { afterEach, beforeAll, expect, rs, test } from '@rstest/core';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createResponsiveLayout } from '../src/components/ResponsiveBoardGrid';
import {
  breakpoints,
  columns,
  gap,
  initialLayouts,
  rowHeight,
} from '../src/demo/model/VirtualExample';
import { DemoRouter } from '../src/demo/route';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
});

afterEach(() => {
  rs.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

test('both responsive layouts include 100 groups of ten distinct metric cards', () => {
  const layouts = initialLayouts();
  for (const width of [360, 1200]) {
    const { cols, layout } = createResponsiveLayout({
      breakpoints,
      cols: columns,
      layouts,
      width,
    });
    expect(cols).toBe(width === 360 ? 2 : 5);
    expect(layout).toHaveLength(100);
    expect(layout.every((group) => group.children?.length === 10)).toBe(true);
    const cards = layout.flatMap((group) => group.children ?? []);
    expect(new Set(cards.map((item) => item.i)).size).toBe(1000);
    expect(cards.every((item) => Number.isFinite(item.payload?.value))).toBe(
      true,
    );
  }
});

test('virtualization opens separately and carries the return preset, query and hash', () => {
  window.history.replaceState(
    null,
    '',
    '/BoardGrid/?view=sales&example=groups#report',
  );
  render(<DemoRouter />);
  const link = screen.getByRole('link', { name: /Виртуализация/ });
  expect(link).toHaveAttribute('target', '_blank');
  expect(link.getAttribute('href')).toContain(
    '/BoardGrid/?view=sales&example=virtual&returnPreset=groups#report',
  );
});

function renderExample() {
  window.history.replaceState(null, '', '/?example=virtual');
  const write = rs.spyOn(Storage.prototype, 'setItem');
  rs.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(940);
  rs.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.dataset.boardGrid !== '') return new DOMRect(0, 0, 940, 600);
      const port = this.closest<HTMLElement>('[data-virtual-board]');
      const rows = Number(this.style.getPropertyValue('--board-rows'));
      return new DOMRect(
        0,
        -(port?.scrollTop ?? 0),
        940,
        rows * (rowHeight + gap) - gap,
      );
    },
  );
  render(<DemoRouter />);
  const port = screen.getByRole('region', { name: 'Группы карточек' });
  const card = () =>
    port.querySelector<HTMLElement>('[data-board-card="widget-1"]');
  const column = () =>
    card()?.style.getPropertyValue('--board-card-position-x');
  const count = () => port.querySelectorAll('[data-virtual-widget]').length;
  return { card, column, count, port, write };
}

function moveFirstCard() {
  const move = screen.getByRole('button', {
    name: 'Переместить карточку 1 «Выручка»',
  });
  fireEvent.click(move);
  fireEvent.keyDown(move, { key: 'ArrowRight' });
  fireEvent.keyDown(move, { key: 'Enter' });
}

function openSettings() {
  fireEvent.click(screen.getByRole('button', { name: 'Настройки сетки' }));
  const dialog = within(screen.getByRole('dialog'));
  return {
    checkbox: (name: string) => dialog.getByRole('checkbox', { name }),
    click: (name: string) =>
      fireEvent.click(dialog.getByRole('button', { name })),
    overscan: dialog.getByRole('spinbutton', { name: 'Запас строк' }),
  };
}

test('cancelling virtual grid settings discards the draft and keeps the defaults', () => {
  const { count, port, write } = renderExample();
  const mounted = count();
  const draft = openSettings();
  fireEvent.click(draft.checkbox('Изменение размера'));
  fireEvent.change(draft.overscan, { target: { value: '5' } });
  fireEvent.click(draft.checkbox('Виртуализация'));
  expect(draft.overscan).toBeDisabled();
  expect(count()).toBe(mounted);
  draft.click('Отмена');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(count()).toBe(mounted);
  expect(port.querySelector('[data-resize]')).toBeInTheDocument();

  const settings = openSettings();
  expect(settings.checkbox('Виртуализация')).toBeChecked();
  expect(settings.checkbox('Изменение размера')).toBeChecked();
  expect(settings.overscan).toHaveValue(1);
  for (const name of [
    'Вертикальное схлопывание',
    'Авторазмещение при переносе',
    'Автоматически увеличивать высоту групп',
    'Запретить пересечения',
    'Только просмотр',
  ]) {
    expect(settings.checkbox(name)).not.toBeChecked();
  }
  expect(write).not.toHaveBeenCalled();
});

test('overscan and read-only mode preserve edits until the example is reset without saving', () => {
  const { column, count, port, write } = renderExample();
  const mounted = count();
  moveFirstCard();
  expect(column()).toBe('1');
  const draft = openSettings();
  fireEvent.click(draft.checkbox('Только просмотр'));
  fireEvent.change(draft.overscan, { target: { value: '5' } });
  draft.click('Применить');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(port.querySelector('[data-board-drag]')).toBeNull();
  expect(count()).toBeGreaterThan(mounted);
  expect(count()).toBeLessThan(100);
  expect(column()).toBe('1');

  const applied = openSettings();
  expect(applied.checkbox('Только просмотр')).toBeChecked();
  expect(applied.overscan).toHaveValue(5);
  fireEvent.click(applied.checkbox('Только просмотр'));
  applied.click('Отмена');
  expect(port.querySelector('[data-board-drag]')).toBeNull();
  expect(column()).toBe('1');

  fireEvent.click(screen.getByRole('button', { name: 'Сбросить пример' }));
  expect(column()).toBe('0');
  expect(count()).toBe(mounted);
  expect(port.querySelector('[data-board-drag]')).not.toBeNull();
  const defaults = openSettings();
  expect(defaults.checkbox('Только просмотр')).not.toBeChecked();
  expect(defaults.overscan).toHaveValue(1);
  expect(write).not.toHaveBeenCalled();
});

test('Tab across read-only metrics reaches the next group toggle without mounting distant groups', () => {
  const { count, port } = renderExample();
  const draft = openSettings();
  fireEvent.click(draft.checkbox('Только просмотр'));
  draft.click('Применить');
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

test('virtual group jumps account for collapsed rows and reset expands them', () => {
  const { port, write } = renderExample();
  const button = (name: string) => screen.getByRole('button', { name });
  const settings = openSettings();
  fireEvent.click(settings.checkbox('Только просмотр'));
  settings.click('Применить');
  fireEvent.click(button('Свернуть группу «Группа 1»'));
  fireEvent.click(button('Перейти'));
  fireEvent.scroll(port);
  // One 67px header and 48 full groups precede group 50.
  expect(port.scrollTop).toBeCloseTo(67 + gap + 48 * 2 * (rowHeight + gap));
  expect(screen.getByRole('heading', { name: 'Группа 50' })).toBeVisible();
  fireEvent.click(button('В начало'));
  fireEvent.scroll(port);
  expect(button('Развернуть группу «Группа 1»')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  fireEvent.click(button('Сбросить пример'));
  expect(button('Свернуть группу «Группа 1»')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(write).not.toHaveBeenCalled();
});

test('virtualized groups mount on demand, retain edits through scrolling, and reset without saving', async () => {
  const { card, column, count, port, write } = renderExample();
  expect(count()).toBeGreaterThanOrEqual(10);
  expect(count()).toBeLessThan(100);
  expect(screen.queryByRole('heading', { name: 'Группа 100' })).toBeNull();
  moveFirstCard();
  expect(column()).toBe('1');

  fireEvent.change(screen.getByLabelText('Группа'), {
    target: { value: '100' },
  });
  const go = screen.getByRole('button', { name: 'Перейти' });
  go.focus();
  fireEvent.click(go);
  fireEvent.scroll(port);
  expect(card()).toBeNull();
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
  expect(column()).toBe('1');
  fireEvent.click(screen.getByRole('button', { name: 'Сбросить пример' }));
  expect(column()).toBe('0');
  expect(write).not.toHaveBeenCalled();
});
