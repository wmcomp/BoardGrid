export const breakpoints = { desktop: 820, mobile: 0 };
export const columns = { desktop: 5, mobile: 2 };
export const gap = 12;
export const rowHeight = 144;
export const groupCount = 100;
export const defaultSettings = {
  autoGrowGroups: false,
  autoPlaceOnDrop: false,
  overscan: 1,
  preventCollision: false,
  readOnly: false,
  resizable: false,
  verticalCompact: false,
  virtualize: true,
};

export const metrics = {
  average: { icon: 'average', name: 'Средний чек', unit: ' ₽' },
  conversion: { icon: 'conversion', name: 'Конверсия', unit: ' %' },
  customers: { icon: 'sources', name: 'Покупатели', unit: '' },
  delivered: { icon: 'check', name: 'Доставлено', unit: '' },
  orders: { icon: 'orders', name: 'Заказы', unit: '' },
  pending: { icon: 'recent', name: 'В пути', unit: '' },
  products: { icon: 'categories', name: 'Товары', unit: '' },
  returns: { icon: 'undo', name: 'Возвраты', unit: '' },
  revenue: { icon: 'revenue', name: 'Выручка', unit: ' ₽' },
  visits: { icon: 'eye', name: 'Визиты', unit: '' },
} as const;

export const kinds: (keyof typeof metrics)[] = [
  'revenue',
  'orders',
  'average',
  'visits',
  'conversion',
  'customers',
  'products',
  'delivered',
  'pending',
  'returns',
];
export const widgetCount = groupCount * kinds.length;
