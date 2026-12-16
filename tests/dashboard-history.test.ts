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

test('each grid setting survives a reload and affects dashboard comparison', () => {
  for (const [key, value] of Object.entries(example.grid)) {
    const changed =
      key === 'packing'
        ? 'horizontal'
        : key === 'collision'
          ? 'prevent'
          : key === 'overscan'
            ? 0
            : !value;
    const grid = { ...example.grid, [key]: changed };
    writeDashboard({ ...example, grid });
    const { dashboard, status } = readDashboard();
    expect(status, key).toBe('restored');
    expect(dashboard.grid, key).toEqual(grid);
    expect(sameDashboard(dashboard, example), key).toBe(false);
  }
});

test('legacy grid flags migrate without overwriting the original save', () => {
  for (const verticalCompact of [false, true]) {
    for (const preventCollision of [undefined, false, true]) {
      const grid = {
        autoPlaceOnDrop: false,
        preventCollision,
        resizable: false,
        verticalCompact,
        virtualize: true,
      };
      const raw = JSON.stringify({ ...example, grid });
      localStorage.setItem(storageKey, raw);
      const { dashboard, status } = readDashboard();
      expect(status).toBe('restored');
      expect(dashboard.grid).toEqual({
        ...example.grid,
        autoPlaceOnDrop: false,
        collision: preventCollision ? 'prevent' : 'push',
        packing: verticalCompact ? 'vertical' : 'none',
        resizable: false,
        virtualize: true,
      });
      expect(localStorage.getItem(storageKey)).toBe(raw);
    }
  }
});

test('saved grids reject unknown policies and malformed legacy flags', () => {
  const legacy = { autoPlaceOnDrop: true, resizable: true };
  for (const grid of [
    { ...example.grid, packing: 'diagonal' },
    { ...example.grid, collision: 'swap' },
    legacy,
    { ...legacy, verticalCompact: null },
    { ...legacy, preventCollision: 1, verticalCompact: true },
  ]) {
    localStorage.setItem(storageKey, JSON.stringify({ ...example, grid }));
    expect(readDashboard().status).toBe('error');
  }
});

test('saved grids reject invalid overscan and non-boolean appearance flags', () => {
  for (const overscan of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, '2', null]) {
    const grid = { ...example.grid, overscan };
    localStorage.setItem(storageKey, JSON.stringify({ ...example, grid }));
    expect(readDashboard().status, String(overscan)).toBe('error');
  }
  for (const key of ['background', 'dragHeading', 'styleless', 'transform']) {
    const grid = { ...example.grid, [key]: 'false' };
    localStorage.setItem(storageKey, JSON.stringify({ ...example, grid }));
    expect(readDashboard().status, key).toBe('error');
  }
});

test('saved grids ignore unknown fields but require the original options', () => {
  const grid = { ...example.grid, unknown: 'ignored' };
  writeDashboard({ ...example, grid });
  const { dashboard, status } = readDashboard();
  expect(status).toBe('restored');
  expect(dashboard.grid).toEqual(example.grid);
  expect(sameDashboard(dashboard, example)).toBe(true);
  for (const key of ['autoPlaceOnDrop', 'resizable', 'packing', 'collision']) {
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
