import {
  createLayout,
  findFreePosition,
  getCollisions,
  gridToPixels,
  pixelsToGrid,
} from '@vauweb/board-grid/core';

export function placeCard(w = 2) {
  const metrics = {
    cols: 4,
    containerPadding: [25, 15],
    gap: [10, 5],
    rowHeight: 50,
    width: 480,
  } as const;
  const options = { cols: metrics.cols };
  const items = createLayout([{ i: 'a', w: 2 }], options);
  const slot = findFreePosition(items, { h: 1, w }, options);
  if (!slot) throw new Error('Нет места');
  const rect = gridToPixels({ ...slot, h: 1, w }, metrics);
  const candidate = pixelsToGrid(rect, metrics);
  const collisions = getCollisions(items, candidate);
  return { candidate, collisions, items, rect };
}

// placeCard(2).rect.left равен 245 px.
