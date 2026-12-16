export const latestOrderId = 10482;
export const orders = [
  ['Александр Орлов', 4950, 'Оплачен'],
  ['Анна Иванова', 2890, 'В обработке'],
  ['Михаил Петров', 1540, 'Оплачен'],
  ['Виктория Волкова', 3200, 'Отменён'],
  ['Ирина Белова', 4600, 'Оплачен'],
] as const;

export const categories = [
  'Электроника',
  'Одежда и обувь',
  'Дом и сад',
  'Спорт',
  'Прочее',
];
export const sources = ['Сайт', 'Маркетплейсы', 'Соцсети', 'Прочее'];

// Each sample represents one day, or a three-day interval for the quarter.
export const salesByPeriod = {
  7: {
    categoryShares: [38, 26, 16, 11, 9],
    conversion: { delta: -0.8 },
    current: [64, 91, 86, 114, 93, 113, 134],
    growth: 8.7,
    orderGrowth: 4.3,
    orders: 356,
    previous: [71, 82, 96, 87, 95, 110, 98],
    revenue: 694820,
    sourceShares: [42, 31, 18, 9],
    visits: 9944,
  },
  30: {
    categoryShares: [34, 25, 20, 13, 8],
    conversion: { delta: -1.6 },
    current: [
      49, 59, 61, 80, 75, 66, 80, 95, 92, 81, 74, 78, 97, 115, 105, 94, 94, 104,
      131, 124, 104, 92, 101, 123, 133, 119, 109, 126, 142, 151,
    ],
    growth: 12.4,
    orderGrowth: 8.2,
    orders: 1482,
    previous: [
      55, 65, 74, 64, 61, 75, 89, 80, 68, 74, 88, 94, 85, 85, 89, 91, 105, 99,
      84, 76, 84, 92, 108, 103, 92, 98, 117, 113, 99, 111,
    ],
    revenue: 2845600,
    sourceShares: [46, 28, 16, 10],
    visits: 43333,
  },
  90: {
    categoryShares: [30, 28, 23, 11, 8],
    conversion: { delta: -2.4 },
    current: [
      61, 70, 73, 66, 81, 72, 83, 112, 113, 87, 89, 104, 96, 110, 139, 120, 99,
      91, 111, 121, 121, 102, 111, 134, 147, 110, 102, 117, 132, 145,
    ],
    growth: 15.2,
    orderGrowth: 9.4,
    orders: 4268,
    previous: [
      67, 63, 64, 77, 86, 93, 84, 71, 66, 86, 91, 86, 96, 86, 99, 102, 83, 99,
      90, 97, 75, 84, 107, 97, 99, 87, 92, 93, 112, 103,
    ],
    revenue: 8389400,
    sourceShares: [48, 26, 14, 12],
    visits: 127024,
  },
};
