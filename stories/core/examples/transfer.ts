import { createLayout, transferItem } from '@vauweb/board-grid/core';

export function transferOrders(step = 3) {
  let items = createLayout([
    { children: [], h: 4, i: 'a', title: 'Продажи', w: 6 },
    { children: [], h: 4, i: 'b', title: 'Финансы', w: 6 },
    { h: 2, i: 'orders', w: 3 },
  ]);
  if (step >= 1) items = transferItem(items, 'orders', { to: ['a'] });
  if (step >= 2) {
    items = transferItem(items, 'orders', {
      autoPlace: true,
      from: ['a'],
      to: ['b'],
    });
  }
  if (step >= 3) items = transferItem(items, 'orders', { from: ['b'] });
  return items;
}

// transferOrders(2) оставляет заказы в группе «Финансы».
// transferOrders() возвращает их на доску.
