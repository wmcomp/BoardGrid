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
import { groupedExample } from './constant';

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

test('restoring the current example preserves undo and redo', () => {
  // A restored example also has fresh item objects and explicit static flags.
  localStorage.setItem(storageKey, JSON.stringify(example));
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

test('restoring a grouped dashboard returns to the flat example and can be undone', () => {
  localStorage.setItem(storageKey, JSON.stringify(groupedExample));
  render(<DemoRouter />);
  const finance = () => screen.queryByRole('heading', { name: 'Финансы' });
  expect(finance()).toBeVisible();
  click('Настройки дашборда');
  click('Восстановить пример');
  expect(finance()).toBeNull();
  const ids = () => readDashboard().dashboard.items.map(({ i }) => i);
  expect(ids()).toEqual(example.items.map(({ i }) => i));
  click('Отменить');
  expect(finance()).toBeVisible();
  expect(ids()).toEqual(groupedExample.items.map(({ i }) => i));
  click('Повторить');
  expect(finance()).toBeNull();
});

test('grouping the current widgets keeps edits and can be undone in one step', () => {
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  click('Настроить «Заказы»');
  click('Закрепить');
  click('Настроить «Выручка»');
  fireEvent.change(screen.getByLabelText('Название'), {
    target: { value: 'Доход' },
  });
  click('Сохранить');
  click('Настроить «Средний чек»');
  click('Удалить виджет');
  const original = readDashboard().dashboard;
  const pinned = original.items.find((item) => item.i === 'orders');
  const group = screen.getByRole('button', { name: 'Сгруппировать виджеты' });
  fireEvent.click(group);
  const grouped = readDashboard().dashboard;
  expect(grouped.days).toBe(7);
  expect(grouped.items.find((item) => item.i === 'orders')).toEqual(pinned);
  expect(
    grouped.items.find((item) => item.i === 'finance')?.children,
  ).toMatchObject([
    { i: 'revenue', payload: { name: 'Доход' } },
    { i: 'dynamic' },
  ]);
  expect(screen.getAllByRole('article')).toHaveLength(7);
  expect(group).toBeDisabled();
  click('Отменить');
  expect(group).toBeEnabled();
  expect(readDashboard().dashboard).toEqual(original);
  click('Повторить');
  expect(group).toBeDisabled();
  expect(readDashboard().dashboard).toEqual(grouped);
});

test('regrouping opens a recreated topic without expanding the other groups', () => {
  render(<DemoRouter />);
  click('Сгруппировать виджеты');
  click('Свернуть группу «Финансы»');
  click('Свернуть группу «Заказы и каналы»');
  click('Настроить группу «Финансы»');
  click('Разгруппировать');
  click('Сгруппировать виджеты');
  expect(
    screen.getByRole('button', { name: 'Свернуть группу «Финансы»' }),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Развернуть группу «Заказы и каналы»' }),
  ).toBeVisible();
});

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

test('resetting an equivalent save with padded names preserves redo and the saved text', () => {
  const saved = JSON.stringify(example, (field, value) =>
    field === 'title' || field === 'name' ? `  ${value}  ` : value,
  );
  localStorage.setItem(storageKey, saved);
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  click('Отменить');
  const restored = localStorage.getItem(storageKey);
  click('Настройки дашборда');
  click('Восстановить пример');
  expect(screen.getByRole('button', { name: 'Повторить' })).toBeEnabled();
  expect(localStorage.getItem(storageKey)).toBe(restored);
  click('Повторить');
  expect(screen.getByLabelText('Период')).toHaveValue('7');
});

test('keeps redo and skips storage writes when saving an unchanged name', () => {
  localStorage.setItem(storageKey, JSON.stringify(groupedExample));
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

test('old demo URLs show one saved dashboard without a preset selector', () => {
  localStorage.setItem(storageKey, JSON.stringify({ ...example, days: 7 }));
  localStorage.setItem(`${storageKey}.groups`, JSON.stringify(groupedExample));
  for (const name of ['groups', 'features', 'virtual', 'unknown']) {
    window.history.replaceState(
      null,
      '',
      `/BoardGrid/?example=${name}&returnPreset=groups#demo`,
    );
    const page = render(<DemoRouter />);
    expect(screen.queryByLabelText('Пресет')).toBeNull();
    expect(
      screen.queryByRole('link', { name: /Возможности сетки|Виртуализация/ }),
    ).toBeNull();
    expect(screen.getByLabelText('Период')).toHaveValue('7');
    expect(screen.queryByRole('heading', { name: 'Финансы' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(example.items.length);
    page.unmount();
  }
});

test('URL changes preserve the dashboard, its history and preview mode', () => {
  render(<DemoRouter />);
  const period = screen.getByLabelText('Период');
  fireEvent.change(period, { target: { value: '7' } });
  click('Просмотр');
  window.history.replaceState(null, '', '/BoardGrid/?example=virtual#orders');
  fireEvent(window, new PopStateEvent('popstate'));
  window.history.replaceState(null, '', '/BoardGrid/?example=virtual#revenue');
  fireEvent(window, new HashChangeEvent('hashchange'));
  expect(screen.getByLabelText('Период')).toBe(period);
  expect(period).toHaveValue('7');
  expect(screen.getByRole('button', { name: 'Редактировать' })).toBeEnabled();
  expect(screen.getByLabelText('Только просмотр')).toBeChecked();
  expect(screen.getByLabelText('Изменение размера')).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Сброс дашборда' })).toBeNull();
  click('Свернуть настройки сетки');
  click('Редактировать');
  click('Отменить');
  expect(period).toHaveValue('30');
});

test('the sidebar starts expanded on every load without taking focus or creating a save', () => {
  const name = 'Настройки сетки';
  for (let load = 0; load < 2; load++) {
    const page = render(<DemoRouter />);
    const toggle = screen.getByRole('button', { name });
    const panel = screen.getByRole('complementary', { name });
    expect(panel).toBeVisible();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-controls', panel.id);
    expect(document.body).toHaveFocus();
    click('Свернуть настройки сетки');
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('complementary', { name })).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
    page.unmount();
  }
});

test('the settings sidebar leaves the dashboard interactive and returns focus when collapsed', () => {
  render(<DemoRouter />);
  const name = 'Настройки сетки';
  const opener = screen.getByRole('button', { name });
  const panel = () => screen.queryByRole('complementary', { name });
  opener.focus();
  fireEvent.click(opener);
  expect(opener).toHaveAttribute('aria-expanded', 'false');
  expect(panel()).toBeNull();
  fireEvent.click(opener);
  expect(opener).toHaveAttribute('aria-expanded', 'true');
  expect(panel()).toBeVisible();
  expect(panel()).toHaveFocus();
  expect(opener).toHaveAttribute('aria-controls', panel()?.id);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('button', { name: /Применить|Отмена/ })).toBeNull();
  click('Свернуть настройки сетки');
  expect(opener).toHaveFocus();
  expect(panel()).toBeNull();
  expect(localStorage.getItem(storageKey)).toBeNull();
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();

  fireEvent.click(opener);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  expect(readDashboard().dashboard.days).toBe(7);
  expect(panel()).toBeVisible();
  const option = screen.getByLabelText('Фоновая сетка');
  option.focus();
  fireEvent.keyDown(option, { key: 'Escape' });
  expect(opener).toHaveFocus();
  expect(opener).toHaveAttribute('aria-expanded', 'false');
  expect(panel()).toBeNull();
});

test('dashboard options apply immediately, undo separately and survive reload', () => {
  const page = render(<DemoRouter />);
  const virtual = { ...example.grid, virtualize: true };
  const overscan = { ...virtual, overscan: 4 };
  const drag = { ...overscan, dragHeading: true };
  const changed = { ...drag, background: true };
  const saved = () => readDashboard().dashboard.grid;
  expect(screen.getByLabelText('Запас строк')).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Виртуализация'));
  expect(saved()).toEqual(virtual);
  expect(screen.getByLabelText('Запас строк')).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Запас строк'), {
    target: { value: '4' },
  });
  expect(saved()).toEqual(overscan);
  fireEvent.click(screen.getByLabelText('Перенос за заголовок'));
  expect(saved()).toEqual(drag);
  fireEvent.click(screen.getByLabelText('Фоновая сетка'));
  expect(saved()).toEqual(changed);
  expect(document.querySelector('[data-board-background]')).toBeInTheDocument();
  for (const grid of [drag, overscan, virtual, example.grid]) {
    click('Отменить');
    expect(saved()).toEqual(grid);
    expect(screen.getByLabelText('Запас строк')).toHaveValue(grid.overscan);
    expect(screen.getByLabelText('Фоновая сетка')).not.toBeChecked();
    expect(document.querySelector('[data-board-background]')).toBeNull();
  }
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  for (const grid of [virtual, overscan, drag, changed]) {
    click('Повторить');
    expect(saved()).toEqual(grid);
  }
  click('Свернуть настройки сетки');
  expect(saved()).toEqual(changed);
  page.unmount();
  render(<DemoRouter />);
  expect(screen.getByLabelText('Запас строк')).toHaveValue(4);
  expect(screen.getByLabelText('Фоновая сетка')).toBeChecked();
  expect(readDashboard().dashboard.grid).toEqual(changed);
});

test('edits after a read failure survive a URL change without overwriting the original', () => {
  localStorage.setItem(storageKey, '{');
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  window.history.replaceState(null, '', '/?example=features');
  fireEvent(window, new PopStateEvent('popstate'));
  expect(screen.getByLabelText('Период')).toHaveValue('7');
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Автосохранение отключено',
  );
  expect(localStorage.getItem(storageKey)).toBe('{');
  click('Сбросить данные');
  click('Заменить текущим дашбордом');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(readDashboard().dashboard.days).toBe(7);
});

test('reset after a failed save clears the draft without retrying the write', () => {
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const write = rs.spyOn(storage, 'setItem').mockImplementation(() => {
    throw new Error('Storage full');
  });
  try {
    render(<DemoRouter />);
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось сохранить');
    click('Сброс дашборда');
    click('Сбросить');
    expect(screen.getByLabelText('Период')).toHaveValue('30');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
  } finally {
    write.mockRestore();
  }
});

test('undo to the saved dashboard discards a failed edit without another write', () => {
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const write = rs.spyOn(storage, 'setItem').mockImplementationOnce(() => {
    throw new Error('Storage full');
  });
  try {
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '90' },
    });
    expect(screen.getByRole('alert')).toBeVisible();
    click('Отменить');
    expect(readDashboard().dashboard.days).toBe(7);
    expect(screen.getByLabelText('Период')).toHaveValue('7');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
  } finally {
    write.mockRestore();
  }
});

test('older saves use the original defaults and restoring the example resets grid settings', () => {
  const { title, days, items } = example;
  localStorage.setItem(storageKey, JSON.stringify({ days, items, title }));
  render(<DemoRouter />);
  expect(screen.queryByRole('alert')).toBeNull();
  const auto = () => screen.getByLabelText('Авторазмещение при переносе');
  expect(auto()).toBeChecked();
  expect(screen.getByLabelText('Изменение размера')).toBeChecked();
  expect(screen.getByLabelText('Уплотнение')).toHaveValue('none');
  expect(screen.getByLabelText('При столкновении')).toHaveValue('push');
  expect(screen.getByLabelText('Виртуализация')).not.toBeChecked();
  expect(
    screen.getByLabelText('Автоматически увеличивать высоту групп'),
  ).not.toBeChecked();
  fireEvent.click(auto());
  expect(readDashboard().dashboard.grid.autoPlaceOnDrop).toBe(false);
  click('Свернуть настройки сетки');
  click('Настройки сетки');
  expect(auto()).not.toBeChecked();
  click('Настройки дашборда');
  click('Восстановить пример');
  expect(readDashboard().dashboard.grid.autoPlaceOnDrop).toBe(true);
  expect(auto()).toBeChecked();
  click('Отменить');
  expect(readDashboard().dashboard.grid.autoPlaceOnDrop).toBe(false);
  expect(auto()).not.toBeChecked();
});

test('legacy grid settings retain their values and use defaults for new options', () => {
  const grid = {
    autoPlaceOnDrop: false,
    preventCollision: true,
    resizable: false,
    verticalCompact: true,
  };
  const raw = JSON.stringify({ ...example, grid });
  localStorage.setItem(storageKey, raw);
  const page = render(<DemoRouter />);
  const restored = {
    ...example.grid,
    autoPlaceOnDrop: false,
    collision: 'prevent',
    packing: 'vertical',
    resizable: false,
  };
  expect(readDashboard()).toMatchObject({
    dashboard: { grid: restored },
    status: 'restored',
  });
  const option = () =>
    screen.getByLabelText('Автоматически увеличивать высоту групп');
  expect(option()).not.toBeChecked();
  expect(screen.getByLabelText('Уплотнение')).toHaveValue('vertical');
  expect(screen.getByLabelText('При столкновении')).toHaveValue('prevent');
  click('Свернуть настройки сетки');
  expect(localStorage.getItem(storageKey)).toBe(raw);

  click('Настройки сетки');
  fireEvent.click(option());
  expect(readDashboard().dashboard.grid).toEqual({
    ...restored,
    autoGrowGroups: true,
  });
  click('Отменить');
  expect(readDashboard().dashboard.grid.autoGrowGroups).toBe(false);
  click('Повторить');
  page.unmount();
  render(<DemoRouter />);
  expect(option()).toBeChecked();
});

test('resetting the dashboard clears history and leaves unrelated storage intact', () => {
  const other = `${storageKey}.groups`;
  localStorage.setItem(other, JSON.stringify(groupedExample));
  localStorage.setItem('unrelated', 'keep');
  try {
    const page = render(<DemoRouter />);
    expect(localStorage.getItem(storageKey)).toBeNull();
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    const reset = openDialog('Сброс дашборда');
    const confirmation = within(
      screen.getByRole('dialog', { name: 'Сбросить дашборд?' }),
    );
    expect(confirmation.queryByRole('checkbox')).toBeNull();
    fireEvent.click(confirmation.getByRole('button', { name: 'Отмена' }));
    expect(reset).toHaveFocus();
    expect(readDashboard().dashboard.days).toBe(7);
    openDialog('Сброс дашборда');
    click('Сбросить');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(reset).toHaveFocus();
    expect(
      screen.getByRole('complementary', { name: 'Настройки сетки' }),
    ).toBeVisible();
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(localStorage.getItem(other)).toBe(JSON.stringify(groupedExample));
    expect(screen.getByLabelText('Период')).toHaveValue('30');
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeDisabled();
    page.unmount();
    render(<DemoRouter />);
    expect(localStorage.getItem(storageKey)).toBeNull();
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '90' },
    });
    expect(readDashboard().dashboard.days).toBe(90);
    expect(localStorage.getItem(other)).toBe(JSON.stringify(groupedExample));
    expect(localStorage.getItem('unrelated')).toBe('keep');
  } finally {
    localStorage.removeItem('unrelated');
  }
});

test('a failed reset preserves the board and focus for retry', () => {
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  const groups = () => screen.getByLabelText('Добавить групп');
  const size = () => screen.getByLabelText('Виджетов в группе');
  const overscan = () => screen.getByLabelText('Запас строк');
  fireEvent.change(groups(), { target: { value: '88' } });
  fireEvent.change(size(), { target: { value: '9' } });
  fireEvent.click(screen.getByLabelText('Виртуализация'));
  fireEvent.change(overscan(), { target: { value: '-1' } });
  expect(overscan()).toBeInvalid();
  const reset = openDialog('Сброс дашборда');
  const confirm = screen.getByRole('button', { name: 'Сбросить' });
  confirm.focus();
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const remove = rs.spyOn(storage, 'removeItem').mockImplementationOnce(() => {
    throw new Error('Storage unavailable');
  });
  try {
    fireEvent.click(confirm);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не удалось сбросить дашборд. Попробуйте ещё раз.',
    );
    expect(readDashboard().dashboard.days).toBe(7);
    expect(screen.getByLabelText('Период')).toHaveValue('7');
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeEnabled();
    expect(confirm).toHaveFocus();
    expect(groups()).toHaveValue(88);
    expect(size()).toHaveValue(9);
    fireEvent.click(confirm);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(screen.getByLabelText('Период')).toHaveValue('30');
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
    expect(reset).toHaveFocus();
    expect(groups()).toHaveValue(0);
    expect(size()).toHaveValue(10);
    expect(
      screen.getByRole('button', { name: 'Добавить группы' }),
    ).toBeDisabled();
    expect(overscan()).toBeDisabled();
    expect(overscan()).toHaveValue(example.grid.overscan);
    expect(overscan()).not.toHaveAttribute('aria-invalid', 'true');
  } finally {
    remove.mockRestore();
  }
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

test('hovering the revenue chart previews a date without changing the slider', () => {
  render(<DemoRouter />);
  const slider = screen.getByRole<HTMLInputElement>('slider', {
    name: 'Выручка по датам',
  });
  const rect = rs
    .spyOn(slider, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, 290, 120));
  try {
    const hover = () =>
      fireEvent.pointerMove(slider, { clientX: 200, pointerType: 'mouse' });
    const leave = () => fireEvent.pointerOut(slider, { pointerType: 'mouse' });
    hover();
    const preview = document.querySelector('.revenue-tip')?.textContent;
    expect(preview).toBeTruthy();
    expect(slider.value).toBe(slider.max);
    leave();
    expect(document.querySelector('.revenue-tip')).toBeNull();
    expect(slider.value).toBe(slider.max);

    act(() => slider.focus());
    fireEvent.change(slider, { target: { value: '7' } });
    const selected = slider.getAttribute('aria-valuetext');
    const tip = document.querySelector('.revenue-tip')?.textContent;
    expect(tip).not.toBe(preview);
    hover();
    expect(document.querySelector('.revenue-tip')?.textContent).toBe(preview);
    expect(slider.value).toBe('7');
    expect(slider).toHaveAttribute('aria-valuetext', selected);
    leave();
    expect(document.querySelector('.revenue-tip')?.textContent).toBe(tip);
    expect(slider).toHaveFocus();
    expect(slider.value).toBe('7');
    expect(slider).toHaveAttribute('aria-valuetext', selected);
    hover();
    fireEvent.pointerDown(slider, { button: 0, pointerType: 'mouse' });
    fireEvent.change(slider, { target: { value: '20' } });
    leave();
    expect(slider.value).toBe('20');
    act(() => slider.blur());
    expect(slider.value).toBe(slider.max);
  } finally {
    rect.mockRestore();
  }
});

test('changes the period, previews a dashboard and restores state after reload', () => {
  const page = render(<DemoRouter />);
  expect(screen.getAllByRole('article')).toHaveLength(8);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  expect(screen.getByText('694 820 ₽')).toBeInTheDocument();
  click('Просмотр');
  expect(
    within(screen.getByRole('main')).queryByRole('button', {
      name: /Переместить|Настроить|Добавить/,
    }),
  ).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Добавить группы' }),
  ).toBeDisabled();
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
    JSON.stringify({ ...example, grid: { ...example.grid, resizable: 'yes' } }),
    JSON.stringify({
      ...example,
      grid: { ...example.grid, autoGrowGroups: 1 },
    }),
    JSON.stringify({ ...example, grid: { ...example.grid, virtualize: null } }),
    JSON.stringify({
      ...example,
      grid: { ...example.grid, collision: 'invalid' },
    }),
    JSON.stringify({ ...example, grid: { ...example.grid, packing: true } }),
    JSON.stringify({
      ...example,
      grid: { ...example.grid, preventCollision: 'true' },
    }),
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

test('resetting an unreadable save enables autosave on the next edit', () => {
  localStorage.setItem(storageKey, '{');
  render(<DemoRouter />);
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Автосохранение отключено',
  );
  click('Сброс дашборда');
  click('Сбросить');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(localStorage.getItem(storageKey)).toBeNull();
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  expect(readDashboard().dashboard.days).toBe(7);
});

test('replacing an unreadable save enables autosave only after a successful write', () => {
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
