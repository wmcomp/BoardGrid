export const catalog = {
  average: 'Средний чек',
  categories: 'Продажи по категориям',
  conversion: 'Конверсия',
  dynamic: 'Динамика выручки',
  orders: 'Заказы',
  recent: 'Последние заказы',
  revenue: 'Выручка',
  sources: 'Источники заказов',
};

export const kinds: (keyof typeof catalog)[] = [
  'revenue',
  'orders',
  'average',
  'conversion',
  'dynamic',
  'sources',
  'recent',
  'categories',
];
export const storageKey = 'board-grid.dashboard.v1';
export const defaultGrid = {
  autoGrowGroups: false,
  autoPlaceOnDrop: true,
  preventCollision: false,
  resizable: true,
  verticalCompact: false,
  virtualize: false,
};
export const gridKeys = Object.keys(
  defaultGrid,
) as (keyof typeof defaultGrid)[];
// All later options can be missing from older saves.
export const requiredGridKeys: (keyof typeof defaultGrid)[] = [
  'autoPlaceOnDrop',
  'resizable',
  'verticalCompact',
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
