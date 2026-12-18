import {
  createLayout,
  type GridOptions,
  updateLayout,
} from '@vauweb/board-grid/core';

export function resizeChart(dx = 2) {
  const options: GridOptions = {
    cols: 12,
    constrainPosition: ({ x, y }) => (y < 10 ? { x, y } : null),
    preventCollision: true,
    snapStep: { x: 2 },
  };
  const layout = createLayout([{ aspectRatio: 2, i: 'chart', w: 4 }], options);
  return updateLayout(layout, 'chart', dx, 0, options, 'e');
}

// resizeChart(2) увеличивает карточку с 4 × 2 до 6 × 3.
