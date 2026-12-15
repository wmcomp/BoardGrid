export const breakpoints = { desktop: 720, mobile: 0 } as const;
export const columns = { desktop: 6, mobile: 2 } as const;
export const gaps = { desktop: [16, 12], mobile: 10 } as const;

export const metrics = {
  average: { name: 'Средний чек', value: '2 840 ₽' },
  categories: { name: 'Товары', value: '864' },
  conversion: { name: 'Конверсия', value: '4,2 %' },
  orders: { name: 'Заказы', value: '1 280' },
  revenue: { name: 'Выручка', value: '3,64 млн ₽' },
  sources: { name: 'Посетители', value: '30 480' },
} as const;

export const catalog = ['sources', 'categories'] as const;
export const initialMetrics = [
  'revenue',
  'orders',
  'average',
  'conversion',
] as const;
export const catalogSelector = '[data-example-catalog]';
