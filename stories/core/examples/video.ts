import {
  createLayout,
  getCellSize,
  type ItemConstraint,
  updateLayout,
} from '@vauweb/board-grid/core';

export function moveVideo(width = 740) {
  const metrics = {
    cols: 6,
    containerPadding: 20,
    gap: [20, 10],
    rowHeight: 40,
    width,
  } as const;
  const options = { cellSize: getCellSize(metrics), cols: metrics.cols };
  const constraints: ItemConstraint[] = [
    { constrainPosition: ({ x, y }) => ({ x, y: Math.max(1, y) }) },
    { constrainPosition: (point) => (point.y < 12 ? point : null) },
    { constrainSize: (size) => (size.w >= 2 ? size : null) },
  ];
  const clips = createLayout(
    [{ aspectRatio: { pixels: 16 / 9 }, constraints, i: 'video', w: 4 }],
    options,
  );
  return updateLayout(clips, 'video', 1, 0, options);
}

// moveVideo(740) размещает видео в (1, 1) на 4 × 5 ячеек.
