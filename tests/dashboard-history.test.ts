import { expect, test } from '@rstest/core';
import { example, type History, history } from '../src/demo/model/dashboard';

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
