import { afterEach, beforeAll, expect, rs, test } from '@rstest/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { updateLayout } from '../src/components/BoardGrid';
import {
  compactLayout,
  example,
  readDashboard,
  saveCompact,
  storageKey,
} from '../src/demo/model/dashboard';
import { salesByPeriod } from '../src/demo/model/sales';
import { DemoRouter } from '../src/demo/route';

beforeAll(() => {
  // jsdom does not yet implement modal dialog methods.
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  localStorage.removeItem(storageKey);
  localStorage.removeItem(`${storageKey}.groups`);
});

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function openDialog(name: string) {
  const opener = screen.getByRole('button', { name });
  opener.focus();
  fireEvent.click(opener);
  // jsdom does not move focus into a modal dialog.
  screen.getByRole('button', { name: 'Закрыть' }).focus();
  return opener;
}

test('restores focus after cancelling, closing or applying card settings', () => {
  render(<DemoRouter />);
  const name = 'Настроить «Заказы»';
  const opener = openDialog(name);
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  );
  expect(opener).toHaveFocus();
  openDialog(name);
  click('Закрыть');
  expect(opener).toHaveFocus();
  openDialog(name);
  click('Закрепить');
  expect(opener).toHaveFocus();
});

test('keeps focus on the board when the opening control disappears', () => {
  localStorage.setItem(
    storageKey,
    JSON.stringify({
      ...example,
      items: example.items.slice(0, 3),
    }),
  );
  render(<DemoRouter />);
  openDialog('Настроить «Заказы»');
  click('Удалить виджет');
  expect(
    screen.getByRole('button', { name: 'Настроить «Средний чек»' }),
  ).toHaveFocus();
  openDialog('Настроить «Средний чек»');
  click('Удалить виджет');
  expect(
    screen.getByRole('button', { name: 'Настроить «Выручка»' }),
  ).toHaveFocus();
  openDialog('Настроить «Выручка»');
  click('Удалить виджет');
  expect(
    screen.getByRole('button', { name: 'Выбрать первый виджет' }),
  ).toHaveFocus();
  openDialog('Выбрать первый виджет');
  click('Заказы');
  expect(
    screen.getByRole('button', { name: 'Настроить «Заказы»' }),
  ).toHaveFocus();
});

for (const [opener, action, settings] of [
  ['Добавить виджет', 'Выручка', 'Настроить «Выручка»'],
  ['Настроить «Заказы»', 'Дублировать', 'Настроить «Заказы»'],
  ['Создать группу', 'Создать группу', 'Настроить группу «Группа 1»'],
]) {
  test(`focuses the new card after ${opener}`, () => {
    render(<DemoRouter />);
    openDialog(opener);
    const dialog = within(screen.getByRole('dialog'));
    if (opener === 'Создать группу') {
      fireEvent.click(dialog.getByRole('checkbox', { name: 'Выручка' }));
    }
    fireEvent.click(dialog.getByRole('button', { name: action }));
    const created = readDashboard().dashboard.items.find(
      (item) => !example.items.some((original) => original.i === item.i),
    );
    expect(created).toBeDefined();
    expect(document.activeElement).toHaveAccessibleName(settings);
    expect(document.activeElement).toHaveAttribute(
      'data-card-action',
      created?.i,
    );
  });
}

test('clearing an empty dashboard preserves redo without writing to storage', () => {
  render(<DemoRouter />);
  click('Настройки дашборда');
  click('Очистить дашборд');
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  click('Отменить');
  const opener = openDialog('Настройки дашборда');
  const write = rs.spyOn(
    Object.getPrototypeOf(localStorage) as Storage,
    'setItem',
  );
  try {
    click('Очистить дашборд');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeEnabled();
    expect(write).not.toHaveBeenCalled();
  } finally {
    write.mockRestore();
  }
  click('Повторить');
  expect(screen.getByLabelText('Период')).toHaveValue('7');
  expect(readDashboard().dashboard.items).toEqual([]);
});

for (const route of ['/', '/?example=groups']) {
  test(`restoring the current example preserves undo and redo on ${route}`, () => {
    window.history.replaceState(null, '', route);
    // A restored example also has fresh item objects and explicit static flags.
    render(<DemoRouter />).unmount();
    render(<DemoRouter />);
    const period = screen.getByLabelText('Период');
    for (const value of ['7', '30', '90']) {
      fireEvent.change(period, { target: { value } });
    }
    click('Отменить');
    expect(period).toHaveValue('30');
    const opener = openDialog('Настройки дашборда');
    const write = rs.spyOn(
      Object.getPrototypeOf(localStorage) as Storage,
      'setItem',
    );
    try {
      click('Восстановить пример');
      expect(opener).toHaveFocus();
      expect(write).not.toHaveBeenCalled();
    } finally {
      write.mockRestore();
    }
    click('Повторить');
    expect(period).toHaveValue('90');
    click('Отменить');
    click('Отменить');
    expect(period).toHaveValue('7');
    click('Настройки дашборда');
    click('Восстановить пример');
    expect(period).toHaveValue('30');
    click('Отменить');
    expect(period).toHaveValue('7');
  });
}

test('restoring the example also resets compact-only changes', () => {
  const compact = compactLayout(example.items);
  const moved = updateLayout(compact, 'revenue', 1, 0, { cols: 2 });
  const items = saveCompact(example.items, moved);
  localStorage.setItem(storageKey, JSON.stringify({ ...example, items }));
  render(<DemoRouter />);
  const compactX = () => compactLayout(readDashboard().dashboard.items)[0].x;
  expect(compactX()).toBe(1);
  click('Настройки дашборда');
  click('Восстановить пример');
  expect(compactX()).toBe(0);
  click('Отменить');
  expect(compactX()).toBe(1);
});

test('keeps redo and skips storage writes when saving an unchanged name', () => {
  window.history.replaceState(null, '', '/?example=groups');
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  click('Отменить');
  const write = rs.spyOn(
    Object.getPrototypeOf(localStorage) as Storage,
    'setItem',
  );
  try {
    for (const name of [
      'Настройки дашборда',
      'Настроить группу «Финансы»',
      'Настроить «Выручка»',
    ]) {
      const opener = openDialog(name);
      const input = screen.getByLabelText<HTMLInputElement>('Название');
      if (name !== 'Настройки дашборда') {
        fireEvent.change(input, { target: { value: `  ${input.value} ` } });
      }
      click('Сохранить');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Повторить' })).toBeEnabled();
      expect(opener).toHaveFocus();
    }
    expect(write).not.toHaveBeenCalled();
    click('Повторить');
    expect(screen.getByLabelText('Период')).toHaveValue('7');
  } finally {
    write.mockRestore();
  }
});

test('routes the two examples to independent saved dashboards and histories', () => {
  const page = render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  click('Настройки дашборда');
  expect(
    screen.getByRole('link', { name: 'Открыть пример с группами' }),
  ).toHaveAttribute('href', '?example=groups');

  window.history.replaceState(null, '', '/?example=groups');
  page.rerender(<DemoRouter />);
  expect(screen.getByRole('heading', { name: 'Финансы' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  expect(screen.getByLabelText('Период')).toHaveValue('30');
  fireEvent.change(screen.getByLabelText('Период'), {
    target: { value: '90' },
  });
  click('Настройки дашборда');
  expect(
    screen.getByRole('link', { name: 'Вернуться к дашборду' }),
  ).toHaveAttribute('href', './');

  window.history.replaceState(null, '', '/?example=unknown');
  page.rerender(<DemoRouter />);
  expect(screen.queryByRole('heading', { name: 'Финансы' })).toBeNull();
  expect(screen.getByLabelText('Период')).toHaveValue('7');
  expect(readDashboard(`${storageKey}.groups`).dashboard.days).toBe(90);
});

test('a flat metric reports no change and has no directional arrow', () => {
  const { conversion } = salesByPeriod[30];
  const { delta } = conversion;
  try {
    conversion.delta = 0;
    render(<DemoRouter />);
    const indicator = screen.getByText('Без изменений').parentElement;
    expect(indicator).toHaveTextContent('Без изменений 0%');
    expect(indicator?.querySelector('svg')).toBeNull();
    expect(indicator).not.toHaveClass('negative');
  } finally {
    conversion.delta = delta;
  }
});

test('changes the period, previews a dashboard and restores state after reload', () => {
  const page = render(<DemoRouter />);
  expect(screen.getAllByRole('article')).toHaveLength(8);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  expect(screen.getByText('694 820 ₽')).toBeInTheDocument();
  click('Просмотр');
  expect(
    screen.queryByRole('button', { name: /Переместить|Настроить|Добавить/ }),
  ).toBeNull();
  page.unmount();
  render(<DemoRouter />);
  expect(screen.getByLabelText('Период')).toHaveValue('7');
});

test('keeps the current dashboard when switching between desktop and compact layouts', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  const media = Object.assign(new window.EventTarget(), { matches: false });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => media,
  });
  try {
    const page = render(<DemoRouter />);
    const columns = () =>
      page.container
        .querySelector<HTMLElement>('[data-board-grid]')
        ?.style.getPropertyValue('--board-columns');
    function resize(compact: boolean) {
      act(() => {
        media.matches = compact;
        media.dispatchEvent(new window.Event('change'));
      });
    }
    expect(columns()).toBe('12');
    resize(true);
    expect(columns()).toBe('2');
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    resize(false);
    expect(columns()).toBe('12');
    expect(screen.getByLabelText('Период')).toHaveValue('7');
    click('Отменить');
    expect(screen.getByLabelText('Период')).toHaveValue('30');
  } finally {
    if (original) Object.defineProperty(window, 'matchMedia', original);
    else Reflect.deleteProperty(window, 'matchMedia');
  }
});

test('creates a dashboard from scratch and undoes and redoes deletion', () => {
  render(<DemoRouter />);
  click('Настройки дашборда');
  click('Очистить дашборд');
  click('Выбрать первый виджет');
  click('Выручка');
  click('Настроить «Выручка»');
  fireEvent.change(screen.getByLabelText('Название'), {
    target: { value: 'Доход' },
  });
  click('Сохранить');
  click('Настроить «Доход»');
  click('Закрепить');
  expect(screen.queryByRole('button', { name: /Переместить/ })).toBeNull();
  click('Настроить «Доход»');
  click('Дублировать');
  expect(screen.getAllByRole('article')).toHaveLength(2);
  fireEvent.click(
    within(screen.getAllByRole('article')[1]).getByRole('button', {
      name: 'Настроить «Доход»',
    }),
  );
  click('Удалить виджет');
  expect(screen.getAllByRole('article')).toHaveLength(1);
  click('Отменить');
  expect(screen.getAllByRole('article')).toHaveLength(2);
  click('Повторить');
  expect(readDashboard().dashboard.items).toHaveLength(1);
  expect(readDashboard().dashboard.items[0]).toMatchObject({
    payload: { name: 'Доход' },
    static: true,
  });
});

test('restores compact positions independently of desktop coordinates', () => {
  const compact = compactLayout(example.items);
  const moved = updateLayout(compact, 'revenue', 1, 0, { cols: 2 });
  const items = saveCompact(example.items, moved);
  localStorage.setItem(storageKey, JSON.stringify({ ...example, items }));
  const restored = readDashboard().dashboard.items;
  expect(restored[0].x).toBe(0);
  expect(compactLayout(restored)[0].x).toBe(1);
});

test('keeps unreadable dashboards intact across edits and a cancelled reset', () => {
  expect(readDashboard().status).toBe('missing');
  for (const stored of [
    '',
    '{',
    JSON.stringify({
      ...example,
      items: [{ ...example.items[0], payload: { kind: 'unknown', name: 'X' } }],
    }),
    JSON.stringify({ ...example, items: [example.items[0], example.items[0]] }),
  ]) {
    localStorage.setItem(storageKey, stored);
    expect(readDashboard().status).toBe('error');
    const page = render(<DemoRouter />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Автосохранение отключено',
    );
    expect(screen.queryByText('Сохранено локально')).toBeNull();
    expect(localStorage.getItem(storageKey)).toBe(stored);
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    click('Отменить');
    click('Сбросить данные');
    click('Отмена');
    expect(localStorage.getItem(storageKey)).toBe(stored);
    page.unmount();
  }
});

test('does not overwrite valid data when storage temporarily denies reads', () => {
  const raw = JSON.stringify({ ...example, title: 'Мой дашборд' }, null, 2);
  localStorage.setItem(storageKey, raw);
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const read = rs.spyOn(storage, 'getItem').mockImplementationOnce(() => {
    throw new Error('Read unavailable');
  });
  try {
    const page = render(<DemoRouter />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не удалось восстановить дашборд',
    );
    click('Настройки дашборда');
    click('Очистить дашборд');
    expect(localStorage.getItem(storageKey)).toBe(raw);
    page.unmount();
    render(<DemoRouter />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Мой дашборд' })).toBeVisible();
    expect(localStorage.getItem(storageKey)).toBe(raw);
  } finally {
    read.mockRestore();
  }
});

test('only a successful confirmed reset enables saving after a failed restore', () => {
  localStorage.setItem(storageKey, '{');
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const write = rs.spyOn(storage, 'setItem').mockImplementationOnce(() => {
    throw new Error('Storage unavailable');
  });
  try {
    render(<DemoRouter />);
    const reset = openDialog('Сбросить данные');
    expect(write).not.toHaveBeenCalled();
    click('Заменить текущим дашбордом');
    expect(reset).toHaveFocus();
    expect(
      screen.queryByRole('button', { name: 'Повторить сохранение' }),
    ).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось сохранить');
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(storageKey)).toBe('{');
    openDialog('Сбросить данные');
    click('Заменить текущим дашбордом');
    expect(screen.getByRole('button', { name: 'Просмотр' })).toHaveFocus();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(readDashboard()).toMatchObject({
      dashboard: { days: 7 },
      status: 'restored',
    });
    click('Отменить');
    expect(readDashboard().dashboard.days).toBe(30);
  } finally {
    write.mockRestore();
  }
});

test('warns when a save fails and retries the current dashboard', () => {
  localStorage.setItem(storageKey, JSON.stringify(example));
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const write = rs.spyOn(storage, 'setItem').mockImplementationOnce(() => {
    throw new Error('Storage full');
  });
  try {
    render(<DemoRouter />);
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось сохранить');
    expect(screen.queryByText('Сохранено локально')).toBeNull();
    expect(readDashboard().dashboard.days).toBe(30);
    expect(
      screen.queryByRole('button', { name: 'Сбросить данные' }),
    ).toBeNull();
    const retry = screen.getByRole('button', { name: 'Повторить сохранение' });
    retry.focus();
    write.mockImplementationOnce(() => {
      throw new Error('Storage still full');
    });
    fireEvent.click(retry);
    expect(retry).toHaveFocus();
    expect(readDashboard().dashboard.days).toBe(30);
    fireEvent.click(retry);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Просмотр' })).toHaveFocus();
    expect(screen.getByText('Сохранено локально')).toBeInTheDocument();
    expect(readDashboard().dashboard.days).toBe(7);
  } finally {
    write.mockRestore();
  }
});

test('creates groups, moves via widget settings, restores and ungroups without losing widgets', () => {
  const page = render(<DemoRouter />);
  function createGroup(name: string, child?: string) {
    click('Создать группу');
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Название'), {
      target: { value: name },
    });
    if (child) fireEvent.click(dialog.getByRole('checkbox', { name: child }));
    fireEvent.click(dialog.getByRole('button', { name: 'Создать группу' }));
  }
  createGroup('Показатели', 'Выручка');
  createGroup('Доходы');
  function members(name: string) {
    return readDashboard()
      .dashboard.items.find((item) => item.title === name)
      ?.children?.map((item) => item.i);
  }
  expect(members('Показатели')).toEqual(['revenue']);
  expect(members('Доходы')).toEqual([]);
  openDialog('Настроить «Выручка»');
  click('В группу «Доходы»');
  expect(
    screen.getByRole('button', { name: 'Настроить «Выручка»' }),
  ).toHaveFocus();
  expect(members('Показатели')).toEqual([]);
  expect(members('Доходы')).toEqual(['revenue']);
  page.unmount();
  render(<DemoRouter />);
  click('Настроить «Выручка»');
  click('На дашборд');
  expect(members('Доходы')).toEqual([]);
  expect(
    readDashboard().dashboard.items.some((item) => item.i === 'revenue'),
  ).toBe(true);
  click('Настроить «Выручка»');
  click('В группу «Показатели»');
  openDialog('Настроить группу «Показатели»');
  click('Разгруппировать');
  expect(
    screen.getByRole('button', { name: 'Настроить «Выручка»' }),
  ).toHaveFocus();
  expect(members('Показатели')).toBeUndefined();
  expect(screen.getAllByRole('article')).toHaveLength(8);
  click('Отменить');
  expect(members('Показатели')).toEqual(['revenue']);
  click('Повторить');
  expect(members('Показатели')).toBeUndefined();
  click('Настроить группу «Доходы»');
  click('Удалить пустую группу');
  expect(readDashboard().dashboard.items).toHaveLength(8);
});
