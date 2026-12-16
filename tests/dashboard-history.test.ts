import { afterEach, expect, test } from '@rstest/core';
import {
  example,
  type History,
  history,
  readDashboard,
  sameDashboard,
  storageKey,
  writeDashboard,
} from '../src/demo/model/dashboard';

afterEach(() => localStorage.removeItem(storageKey));

test('each grid setting survives a reload and affects preset comparison', () => {
  for (const [key, value] of Object.entries(example.grid)) {
    const grid = { ...example.grid, [key]: !value };
    writeDashboard({ ...example, grid });
    const { dashboard, status } = readDashboard();
    expect(status, key).toBe('restored');
    expect(dashboard.grid, key).toEqual(grid);
    expect(sameDashboard(dashboard, example), key).toBe(false);
  }
});

test('saved grids ignore unknown fields but require the original options', () => {
  const grid = { ...example.grid, unknown: 'ignored' };
  writeDashboard({ ...example, grid });
  const { dashboard, status } = readDashboard();
  expect(status).toBe('restored');
  expect(dashboard.grid).toEqual(example.grid);
  expect(sameDashboard(dashboard, example)).toBe(true);
  for (const key of ['autoPlaceOnDrop', 'resizable', 'verticalCompact']) {
    writeDashboard({ ...example, grid: { ...grid, [key]: undefined } });
    expect(readDashboard().status, key).toBe('error');
  }
});

test('the dashboard keeps 50 undo steps and clears redo only after a new edit', () => {
  let state: History = { current: example, future: [], past: [] };
  for (let edit = 1; edit <= 51; edit++)
    state = history(state, { ...example, title: String(edit) });
  for (let edit = 50; edit >= 1; edit--) {
    state = history(state, 'undo');
    expect(state.current.title).toBe(String(edit));
  }
  expect(history(state, 'undo')).toBe(state);
  expect(history(state, state.current)).toBe(state);
  state = history(state, 'redo');
  expect(state.current.title).toBe('2');
  state = history(state, { ...state.current, days: 7 });
  expect(history(state, 'redo')).toBe(state);
  expect(history(state, 'undo').current).toMatchObject({
    days: 30,
    title: '2',
  });
});
