export const metricChanges = {
  negative: { icon: 'arrowDown', label: 'Снижение на' },
  neutral: { icon: null, label: 'Без изменений' },
  positive: { icon: 'arrowUp', label: 'Рост на' },
} as const;

export const trends = {
  average:
    'M0 31 9 28 17 17 25 23 32 21 40 10 48 14 56 13 65 22 73 19 81 9 91 13 100 4',
  conversion:
    'M0 12 9 16 16 8 23 16 31 11 39 22 48 18 54 21 62 15 70 22 78 20 85 29 92 24 100 31',
  orders:
    'M0 32 9 27 17 28 25 20 33 26 41 25 49 14 57 16 65 9 74 17 83 11 91 12 100 3',
  revenue:
    'M0 35 8 30 16 31 24 21 31 24 38 19 45 22 53 12 60 10 67 16 74 16 82 11 89 13 100 3',
};

export const colors = ['#385bf6', '#20b8a6', '#9471f9', '#ffb648'];

export const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
});
export const dailyLimit = 160000;
export const revenueTicks = [0, 25, 50, 75, 100];
const dateIntervals = 6;
export const dateTicks = Array.from(
  { length: dateIntervals + 1 },
  (_, index) => index / dateIntervals,
);
