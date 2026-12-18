import { createLayout, wrapCompactor } from '@vauweb/board-grid/core';

export function wrapCards(cols = 4) {
  return createLayout(
    [
      { h: 2, i: 'a', w: 3 },
      { i: 'b', w: 2 },
      { i: 'c', w: 1 },
    ],
    { cols, compactor: wrapCompactor },
  );
}

// wrapCards(4) переносит b и c на строку y = 2.
