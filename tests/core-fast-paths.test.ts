import { expect, test } from '@rstest/core';
import { constrainPosition } from '../src/components/BoardGrid/constraints';
import {
  createLayout,
  fastVerticalCompactor,
  transferItem,
  updateLayout,
} from '../src/components/BoardGrid/core';
import { sameGeometry, samePath } from '../src/components/BoardGrid/layoutTree';
import { validateReservations } from '../src/components/BoardGrid/reservations';
import { readCounter } from './performance/metrics';

test('a single reservation needs no collision sweep', () => {
  const columns = readCounter();
  const cards = [columns.track({ h: 1, i: 'card', w: 1, x: 0, y: 0 }, 'x')];
  validateReservations(cards, cards, cards);
  expect(columns.count()).toBe(0);
});

test('built-in packing skips the automatic order check', () => {
  for (const compactor of [undefined, fastVerticalCompactor]) {
    const columns = readCounter();
    const card = columns.track({ i: 'card', x: 1, y: 2 }, 'x');
    const [packed] = createLayout([card], { compactor });
    // Copy, validate and reserve. Only a custom compactor needs input order.
    expect(columns.count()).toBeLessThanOrEqual(3);
    expect(packed.y).toBe(compactor ? 0 : 2);
  }
});

test('shared paths, layouts and cards need no structural comparison', () => {
  const path = readCounter();
  const pathInput = path.track(['outer', 'inner'], 'length');
  const layout = readCounter();
  const layoutInput = layout.track(createLayout([{ i: 'card' }]), 'length');
  const card = readCounter();
  const cardInput = card.track(layoutInput[0], 'i');

  expect(samePath(pathInput, pathInput)).toBe(true);
  expect(sameGeometry(layoutInput, layoutInput)).toBe(true);
  expect(sameGeometry([cardInput], [cardInput])).toBe(true);
  expect(path.count()).toBe(0);
  expect(layout.count()).toBe(0);
  expect(card.count()).toBe(0);
});

test('moving with an empty rule list only iterates it for input validation', () => {
  const rules = readCounter();
  const rulesInput = rules.track([], Symbol.iterator);
  const items = [
    { constraints: rulesInput, h: 1, i: 'card', w: 1, x: 0, y: 0 },
  ];
  expect(updateLayout(items, 'card', 1, 0)[0].x).toBe(1);
  expect(rules.count()).toBe(1);
});

test('a grid rule runs once with either missing or empty item rules', () => {
  const card = { h: 1, i: 'card', w: 1, x: 0, y: 0 };
  for (const constraints of [undefined, []]) {
    const item = { ...card, constraints };
    let calls = 0;
    const target = { x: 1, y: 0 };
    const grid = {
      cols: 2,
      constrainPosition() {
        calls++;
        return target;
      },
    };
    expect(constrainPosition(item, [item], card, grid)).toEqual(target);
    expect(calls).toBe(1);
  }
});

test('automatic placement without rules reads the incoming height only to copy the card', () => {
  const group = { children: [], h: 1, i: 'group', w: 1, x: 0, y: 0 };
  const card = readCounter();
  const cardInput = card.track({ h: 1, i: 'card', w: 1, x: 1, y: 0 }, 'h');
  const moved = transferItem([group, cardInput], 'card', {
    autoPlace: true,
    rows: 1,
    to: ['group'],
  });
  expect(moved[0].children).toMatchObject([{ i: 'card', x: 0, y: 0 }]);
  expect(card.count()).toBeLessThanOrEqual(1);
});

test('a blocked transfer skips the height search when the card cannot shrink', () => {
  const child = { h: 1, i: 'child', w: 1, x: 0, y: 0 };
  const group = { ...child, children: [child], i: 'group' };
  function obstacleReads(h: number, fixedRatio: boolean) {
    const obstacle = readCounter();
    const obstacleInput = obstacle.track(
      { ...child, i: 'pin', static: true, y: 1 },
      'x',
    );
    const card = {
      ...child,
      h,
      i: 'card',
      x: 1,
      ...(fixedRatio && { aspectRatio: 1 / h, isResizable: false }),
    };
    const items = [group, card, obstacleInput];
    const moved = transferItem(items, 'card', {
      autoPlace: true,
      to: ['group'],
    });
    expect(moved).toBe(items);
    return obstacle.count();
  }
  // Neither a plain card nor a non-resizable proportional card can use a
  // partial fit. A taller card must not trigger a binary search for one.
  for (const fixedRatio of [false, true]) {
    expect(obstacleReads(4096, fixedRatio)).toBeLessThanOrEqual(
      obstacleReads(1, fixedRatio),
    );
  }
});

test('a resize blocked at the board edge stops before applying snap steps', () => {
  const steps = readCounter();
  const item = steps.track(
    { h: 1, i: 'card', snapStep: 2, w: 2, x: 0, y: 0 },
    'snapStep',
  );
  const items = [item];
  const resized = updateLayout(items, 'card', 2, 0, { cols: 2 }, 'e');
  // The step is read once to validate the card. There is no size to snap.
  expect(steps.count()).toBe(1);
  expect(resized).toBe(items);
});

test('a negative compactor coordinate stops validation before the next card', () => {
  for (const invalid of [{ x: -1 }, { y: -1 }]) {
    const reads = readCounter();
    expect(() =>
      createLayout([{ i: 'a' }, { i: 'b' }], {
        compactor: ([a, b]) => [{ ...a, ...invalid }, reads.track(b, 'x')],
      }),
    ).toThrow(RangeError);
    expect(reads.count()).toBe(0);
  }
});
