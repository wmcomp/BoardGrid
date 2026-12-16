import { afterEach, beforeAll, expect, rs, test } from '@rstest/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { updateLayout } from '../src/components/BoardGrid';
import {
  compactLayout,
  example,
  groupedExample,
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
    const groups = route.includes('groups');
    localStorage.setItem(
      groups ? `${storageKey}.groups` : storageKey,
      JSON.stringify(groups ? groupedExample : example),
    );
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

test('resetting an equivalent save with padded names preserves redo and the saved text', () => {
  const key = `${storageKey}.groups`;
  window.history.replaceState(null, '', '/?example=groups');
  const saved = JSON.stringify(groupedExample, (field, value) =>
    field === 'title' || field === 'name' ? `  ${value}  ` : value,
  );
  localStorage.setItem(key, saved);
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  click('Отменить');
  const restored = localStorage.getItem(key);
  click('Настройки дашборда');
  click('Восстановить пример');
  expect(screen.getByRole('button', { name: 'Повторить' })).toBeEnabled();
  expect(localStorage.getItem(key)).toBe(restored);
  click('Повторить');
  expect(screen.getByLabelText('Период')).toHaveValue('7');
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
  window.history.replaceState(null, '', '/BoardGrid/?view=sales#demo');
  render(<DemoRouter />);
  const preset = () => screen.getByRole('combobox', { name: 'Пресет' });
  expect(preset()).toHaveDisplayValue('Стандартный');
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  fireEvent.change(preset(), { target: { value: `${storageKey}.groups` } });
  expect(window.location.href).toContain(
    '/BoardGrid/?view=sales&example=groups#demo',
  );
  expect(preset()).toHaveDisplayValue('С группами');
  expect(preset()).toHaveFocus();
  expect(screen.getByRole('heading', { name: 'Финансы' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  expect(screen.getByLabelText('Период')).toHaveValue('30');
  fireEvent.change(screen.getByLabelText('Период'), {
    target: { value: '90' },
  });
  fireEvent.change(preset(), { target: { value: storageKey } });
  expect(window.location.href).toContain('/BoardGrid/?view=sales#demo');
  expect(screen.queryByRole('heading', { name: 'Финансы' })).toBeNull();
  expect(screen.getByLabelText('Период')).toHaveValue('7');
  expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
  expect(readDashboard(`${storageKey}.groups`).dashboard.days).toBe(90);
  click('Просмотр');
  fireEvent.change(preset(), { target: { value: `${storageKey}.groups` } });
  expect(screen.getByRole('button', { name: 'Редактировать' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Настройки сетки' })).toBeNull();
});

test('falls back to the standard preset for unknown example URLs', () => {
  window.history.replaceState(null, '', '/?example=unknown');
  render(<DemoRouter />);
  expect(screen.getByLabelText('Пресет')).toHaveDisplayValue('Стандартный');
  expect(screen.queryByRole('heading', { name: 'Финансы' })).toBeNull();
});

test('same-preset navigation updates the feature link without resetting dashboard edits', () => {
  window.history.replaceState(null, '', '/BoardGrid/?view=sales#start');
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  const link = screen.getByRole('link', { name: /Возможности сетки/ });
  window.history.replaceState(null, '', '/BoardGrid/?view=sales#orders');
  fireEvent(window, new HashChangeEvent('hashchange'));
  expect(link.getAttribute('href')).toContain(
    '?view=sales&example=features#orders',
  );
  window.history.replaceState(null, '', '/BoardGrid/?view=summary#chart');
  fireEvent(window, new PopStateEvent('popstate'));
  expect(link.getAttribute('href')).toContain(
    '?view=summary&example=features#chart',
  );
  expect(screen.getByLabelText('Период')).toHaveValue('7');
  click('Отменить');
  expect(screen.getByLabelText('Период')).toHaveValue('30');
});

function selectPreset(key: string) {
  fireEvent.change(screen.getByLabelText('Пресет'), { target: { value: key } });
}

test('visiting an example keeps the dashboard draft and preview mode', () => {
  localStorage.setItem(storageKey, '{');
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  click('Просмотр');
  selectPreset('virtual');
  expect(screen.getByLabelText('Пресет')).toHaveDisplayValue('Виртуализация');
  expect(screen.getByLabelText('Пресет')).toHaveFocus();
  expect(screen.queryByRole('alert')).toBeNull();
  click('К дашборду');
  expect(screen.getByLabelText('Период')).toHaveValue('7');
  expect(screen.getByRole('button', { name: 'Редактировать' })).toBeEnabled();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Автосохранение отключено',
  );
  expect(localStorage.getItem(storageKey)).toBe('{');
});

test('edits after a read failure survive preset changes without overwriting the original', () => {
  localStorage.setItem(storageKey, '{');
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  selectPreset(`${storageKey}.groups`);
  expect(screen.queryByRole('alert')).toBeNull();
  selectPreset(storageKey);
  expect(screen.getByLabelText('Период')).toHaveValue('7');
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Автосохранение отключено',
  );
  expect(localStorage.getItem(storageKey)).toBe('{');
  click('Сбросить данные');
  click('Заменить текущим дашбордом');
  selectPreset(`${storageKey}.groups`);
  selectPreset(storageKey);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(readDashboard().dashboard.days).toBe(7);
});

test('deleting one or all presets clears only the corresponding drafts', () => {
  const other = `${storageKey}.groups`;
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const write = rs.spyOn(storage, 'setItem').mockImplementation(() => {
    throw new Error('Storage full');
  });
  try {
    render(<DemoRouter />);
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    selectPreset(other);
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '90' },
    });
    selectPreset(storageKey);
    expect(screen.getByLabelText('Период')).toHaveValue('7');
    click('Настройки сетки');
    click('Удалить сохранения');
    click('Удалить');
    selectPreset(other);
    expect(screen.getByLabelText('Период')).toHaveValue('90');
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось сохранить');
    selectPreset(storageKey);
    expect(screen.getByLabelText('Период')).toHaveValue('30');
    expect(screen.queryByRole('alert')).toBeNull();
    click('Настройки сетки');
    click('Удалить сохранения');
    fireEvent.click(screen.getByLabelText('Удалить сохранения всех пресетов'));
    click('Удалить');
    selectPreset(other);
    expect(screen.getByLabelText('Период')).toHaveValue('30');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(write).toHaveBeenCalledTimes(2);
  } finally {
    write.mockRestore();
  }
});

test('undo to the saved dashboard discards a failed edit before switching presets', () => {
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
    selectPreset(`${storageKey}.groups`);
    selectPreset(storageKey);
    expect(screen.getByLabelText('Период')).toHaveValue('7');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
  } finally {
    write.mockRestore();
  }
});

test('older saves use the original grid defaults and settings follow the preset', () => {
  const { title, days, items } = example;
  localStorage.setItem(storageKey, JSON.stringify({ days, items, title }));
  render(<DemoRouter />);
  expect(screen.queryByRole('alert')).toBeNull();
  click('Настройки сетки');
  const auto = () => screen.getByLabelText('Авторазмещение при переносе');
  expect(auto()).toBeChecked();
  expect(screen.getByLabelText('Изменение размера')).toBeChecked();
  expect(screen.getByLabelText('Вертикальное схлопывание')).not.toBeChecked();
  expect(screen.getByLabelText('Запретить пересечения')).not.toBeChecked();
  expect(screen.getByLabelText('Виртуализация')).not.toBeChecked();
  expect(
    screen.getByLabelText('Автоматически увеличивать высоту групп'),
  ).not.toBeChecked();
  fireEvent.click(auto());
  click('Применить');
  expect(readDashboard().dashboard.grid.autoPlaceOnDrop).toBe(false);
  fireEvent.change(screen.getByLabelText('Пресет'), {
    target: { value: `${storageKey}.groups` },
  });
  click('Настройки сетки');
  expect(auto()).toBeChecked();
  click('Применить');
  expect(localStorage.getItem(`${storageKey}.groups`)).toBeNull();
  fireEvent.change(screen.getByLabelText('Пресет'), {
    target: { value: storageKey },
  });
  click('Настройки дашборда');
  click('Восстановить пример');
  expect(readDashboard().dashboard.grid.autoPlaceOnDrop).toBe(true);
  click('Отменить');
  expect(readDashboard().dashboard.grid.autoPlaceOnDrop).toBe(false);
});

test('legacy grid settings retain their values and default new options to off', () => {
  const grid = {
    autoPlaceOnDrop: false,
    resizable: false,
    verticalCompact: true,
  };
  const raw = JSON.stringify({ ...example, grid });
  localStorage.setItem(storageKey, raw);
  const page = render(<DemoRouter />);
  const restored = {
    ...grid,
    autoGrowGroups: false,
    preventCollision: false,
    virtualize: false,
  };
  expect(readDashboard()).toMatchObject({
    dashboard: { grid: restored },
    status: 'restored',
  });
  const option = () =>
    screen.getByLabelText('Автоматически увеличивать высоту групп');
  click('Настройки сетки');
  expect(option()).not.toBeChecked();
  click('Применить');
  expect(localStorage.getItem(storageKey)).toBe(raw);

  click('Настройки сетки');
  fireEvent.click(option());
  click('Применить');
  expect(readDashboard().dashboard.grid).toEqual({
    ...restored,
    autoGrowGroups: true,
  });
  click('Отменить');
  expect(readDashboard().dashboard.grid.autoGrowGroups).toBe(false);
  click('Повторить');
  page.unmount();
  render(<DemoRouter />);
  click('Настройки сетки');
  expect(option()).toBeChecked();
});

test('deleting saves resets history and leaves other presets intact unless selected', () => {
  const other = `${storageKey}.groups`;
  localStorage.setItem(other, JSON.stringify(groupedExample));
  localStorage.setItem('unrelated', 'keep');
  try {
    const page = render(<DemoRouter />);
    expect(localStorage.getItem(storageKey)).toBeNull();
    fireEvent.change(screen.getByLabelText('Период'), {
      target: { value: '7' },
    });
    click('Настройки сетки');
    click('Удалить сохранения');
    click('Отмена');
    expect(readDashboard().dashboard.days).toBe(7);
    click('Удалить сохранения');
    click('Удалить');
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
    click('Настройки сетки');
    click('Удалить сохранения');
    fireEvent.click(screen.getByLabelText('Удалить сохранения всех пресетов'));
    click('Удалить');
    expect(localStorage.getItem(other)).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('keep');
  } finally {
    localStorage.removeItem('unrelated');
  }
});

test('a failed deletion preserves the board and allows retry', () => {
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const remove = rs.spyOn(storage, 'removeItem').mockImplementationOnce(() => {
    throw new Error('Storage unavailable');
  });
  try {
    click('Настройки сетки');
    click('Удалить сохранения');
    click('Удалить');
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось удалить');
    expect(readDashboard().dashboard.days).toBe(7);
    expect(screen.getByLabelText('Период')).toHaveValue('7');
    click('Удалить');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
  } finally {
    remove.mockRestore();
  }
});

test('a partial deletion reports the remaining preset and keeps focus for retry', () => {
  const other = `${storageKey}.groups`;
  localStorage.setItem(other, JSON.stringify(groupedExample));
  render(<DemoRouter />);
  fireEvent.change(screen.getByLabelText('Период'), { target: { value: '7' } });
  const settings = openDialog('Настройки сетки');
  click('Удалить сохранения');
  fireEvent.click(screen.getByLabelText('Удалить сохранения всех пресетов'));
  expect(screen.getByText(/Все пресеты вернутся/)).toHaveTextContent(
    'несохранённые черновики',
  );
  const confirm = screen.getByRole('button', { name: 'Удалить' });
  confirm.focus();
  const storage = Object.getPrototypeOf(localStorage) as Storage;
  const original = storage.removeItem;
  const remove = rs
    .spyOn(storage, 'removeItem')
    .mockImplementationOnce((key) => original.call(localStorage, key))
    .mockImplementationOnce(() => {
      throw new Error('Storage unavailable');
    });
  try {
    fireEvent.click(confirm);
    expect(localStorage.getItem(other)).toBeNull();
    expect(readDashboard().dashboard.days).toBe(7);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Удалена только часть сохранений. Пресет «Стандартный» остался без изменений.',
    );
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeEnabled();
    expect(confirm).toHaveFocus();
    fireEvent.click(confirm);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(screen.getByLabelText('Период')).toHaveValue('30');
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
    expect(settings).toHaveFocus();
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
    JSON.stringify({ ...example, grid: { ...example.grid, resizable: 'yes' } }),
    JSON.stringify({
      ...example,
      grid: { ...example.grid, autoGrowGroups: 1 },
    }),
    JSON.stringify({ ...example, grid: { ...example.grid, virtualize: null } }),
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

test('deleting an unreadable save enables autosave on the next edit', () => {
  localStorage.setItem(storageKey, '{');
  render(<DemoRouter />);
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Автосохранение отключено',
  );
  click('Настройки сетки');
  click('Удалить сохранения');
  click('Удалить');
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
