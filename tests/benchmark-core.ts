import assert from 'node:assert/strict';
import {
  createLayout,
  fastVerticalCompactor,
  findFreePosition,
  transferItem,
  updateLayout,
  wrapCompactor,
} from '@vauweb/board-grid/core';

// Only the operation and a single output read are timed. Build reusable
// inputs outside the loop, with no proxies or instrumentation in this process.
function cell(index: number, x: number, y: number) {
  return { h: 1, i: String(index), w: 1, x, y };
}

function scenarios(n: number) {
  const line = Array.from({ length: n }, (_, i) => cell(i, i, 0));
  const column = line.map((item, y) => ({ ...item, x: 0, y }));
  const twoColumns = line.map((_, i) => cell(i, i % 2, Math.floor(i / 2)));
  const gap = [...column.slice(1), cell(0, 0, 0)];
  const wide = column.map((item) => ({ ...item, w: n * 8 }));
  // An odd stride permutes a power of two. The highest row and total
  // width of the dense row are exactly at the counting and lane budgets.
  const shuffled = column.map((item, i) => ({
    ...item,
    y: (((i * 53) % n) + 1) * 8,
  }));
  const dense = line.map((item) => ({ ...item, w: 8, x: item.x * 8 }));
  // A slot is eight columns wide. At a 2:1 ratio the height limit forces
  // every card to find the last width that rounds to three rows.
  const proportional = line.map(({ i, x, y }) => ({
    aspectRatio: 2,
    i,
    maxH: 3,
    x: x * 8,
    y,
  }));
  const pins = [{ ...column[0], static: true }, ...column.slice(1)];
  const measured = Array.from({ length: n / 2 }, (_, i) => [
    { aspectRatio: { pixels: 1 }, i: `video${i}`, w: 3, x: 0, y: 3 * i },
    cell(i, 0, 3 * i + 2),
  ]).flat();
  const group = [
    { ...cell(0, 0, 0), children: column.slice(2), h: n, i: 'group' },
    cell(0, 1, 0),
  ];
  const single = { h: 1, w: 1 };
  const metrics = { cellSize: { height: 40, width: 40 }, cols: 3 };
  const drag = n / 2 - 1;
  return [
    {
      expected: n,
      name: 'search row',
      run: () => findFreePosition(line, single, { cols: n + 1 })?.x,
    },
    {
      expected: n,
      name: 'search column',
      run: () => findFreePosition(column, single, { cols: 1 })?.y,
    },
    {
      expected: 8 * (n - 1),
      name: 'pack dense row',
      run: () => fastVerticalCompactor(dense, { cols: n * 8 })[n - 1].x,
    },
    {
      expected: 53 % n,
      name: 'pack shuffled',
      run: () => fastVerticalCompactor(shuffled, { cols: 1 })[1].y,
    },
    {
      expected: n - 1,
      name: 'pack full spans',
      run: () => fastVerticalCompactor(wide, { cols: n * 8 })[n - 1].y,
    },
    {
      expected: n - 1,
      name: 'wrap past pin',
      run: () => wrapCompactor(pins, { autoOrder: true, cols: 1 })[n - 1].y,
    },
    {
      expected: 1,
      name: 'drag to gap',
      run: () => updateLayout(gap, '0', 1, 0)[n - 1].x,
    },
    {
      expected: drag,
      name: 'reorder column',
      run: () => updateLayout(twoColumns, '0', 0, drag)[0].y,
    },
    {
      expected: n,
      name: 'resize cascade',
      run: () => updateLayout(column, '0', 0, 1, {}, 's')[n - 1].y,
    },
    {
      expected: 2,
      name: 'fit pixel heights',
      run: () => createLayout(measured, metrics)[n - 2].h,
    },
    {
      expected: 6,
      name: 'fit ratio widths',
      run: () =>
        createLayout(proportional, { cols: n * 8, itemsPerRow: n })[n - 1].w,
    },
    {
      expected: 0,
      name: 'transfer to group',
      run: () =>
        transferItem(group, '0', { autoPlace: true, to: ['group'] })[0]
          .children?.[n - 2]?.y,
    },
  ];
}

function medianUs(
  run: () => number | undefined,
  expected: number,
  iterations: number,
) {
  assert.equal(run(), expected);
  const samples: number[] = [];
  for (let round = -4; round < 11; round++) {
    let sum = 0;
    const start = performance.now();
    for (let i = 0; i < iterations; i++) sum += run() ?? Number.NaN;
    const elapsed = performance.now() - start;
    assert.equal(sum, expected * iterations);
    if (round >= 0) samples.push((elapsed * 1000) / iterations);
  }
  return samples.sort((a, b) => a - b)[5];
}

const results = [];
for (const cards of [16, 256, 4096]) {
  for (const { name, run, expected } of scenarios(cards)) {
    const us = medianUs(run, expected, 8192 / cards);
    results.push({
      cards,
      medianUs: Number(us.toFixed(2)),
      nsPerCard: Math.round((1000 * us) / cards),
      operation: name,
    });
  }
}
console.log(
  `BoardGrid core · Node ${process.version} · median of 11 batches after 4 warm-ups, 8192 cards per batch`,
);
results.sort(
  (a, b) => a.operation.localeCompare(b.operation) || a.cards - b.cards,
);
console.table(results, ['operation', 'cards', 'medianUs', 'nsPerCard']);
