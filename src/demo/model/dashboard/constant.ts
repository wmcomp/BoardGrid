import type { GridSettings } from '../grid';

export const catalog = {
  average: 'Средний чек',
  categories: 'Продажи по категориям',
  conversion: 'Конверсия',
  customers: 'Покупатели',
  delivered: 'Доставлено',
  dynamic: 'Динамика выручки',
  orders: 'Заказы',
  pending: 'В пути',
  products: 'Товары',
  recent: 'Последние заказы',
  returns: 'Возвраты',
  revenue: 'Выручка',
  sources: 'Источники заказов',
  visits: 'Посетители',
};

export const initialKinds: (keyof typeof catalog)[] = [
  'revenue',
  'orders',
  'average',
  'conversion',
  'dynamic',
  'sources',
  'recent',
  'categories',
];
export const kinds = Object.keys(catalog) as (keyof typeof catalog)[];
export const metricKinds = [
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
] as const;
export const groupTopics = [
  { id: 'finance', kinds: ['revenue', 'average', 'dynamic'], title: 'Финансы' },
  {
    id: 'channels',
    kinds: [
      'orders',
      'conversion',
      'sources',
      'visits',
      'customers',
      'products',
      'delivered',
      'pending',
      'returns',
    ],
    title: 'Заказы и каналы',
  },
] as const;
export const catalogSelector = '[data-catalog-kind]';
export const storageKey = 'board-grid.dashboard.v1';
// Older saves use verticalCompact and preventCollision for the last two.
export const requiredGridKeys: (keyof GridSettings)[] = [
  'autoPlaceOnDrop',
  'resizable',
  'packing',
  'collision',
];
export const maxNameLength = 64;
export const periods = [7, 30, 90] as const;
export const historyLimit = 50;
export const compactCols = 2;
export const desktopCols = 12;
export const dashboardRowHeight = 67;
export const groupSize = { h: 5, minH: 3, minW: 4, w: 6 };
export const widgetSizes = {
  chart: { h: 4, minH: 3, minW: 4, w: 5 },
  metric: { h: 2, minH: 2, minW: 3, w: 3 },
  wide: { h: 4, minH: 3, minW: 5, w: 7 },
};
