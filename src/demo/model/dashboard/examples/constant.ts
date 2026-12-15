import { createLayout } from '../../../../components/BoardGrid';
import { group, widget } from '../cards';
import { defaultGrid, desktopCols, groupSize, kinds } from '../constant';
import type { Dashboard, Kind, Widget } from '../types';

export const example: Dashboard = {
  days: 30,
  grid: defaultGrid,
  items: createLayout(
    kinds.map((kind) => widget(kind, kind)),
    { cols: desktopCols },
  ),
  title: 'Обзор продаж',
};

function sampleGroup(
  id: string,
  title: string,
  first: Kind,
  second: Kind,
  chart: Kind,
) {
  return {
    ...group(id, title),
    children: createLayout<Widget>(
      [
        widget(first, first),
        widget(second, second),
        { ...widget(chart, chart), w: groupSize.w },
      ],
      { cols: groupSize.w },
    ),
    h: 6,
  };
}

export const groupedExample: Dashboard = {
  ...example,
  items: createLayout<Widget>(
    [
      sampleGroup('finance', 'Финансы', 'revenue', 'average', 'dynamic'),
      sampleGroup(
        'channels',
        'Заказы и каналы',
        'orders',
        'conversion',
        'sources',
      ),
      widget('recent', 'recent'),
      widget('categories', 'categories'),
    ],
    { cols: desktopCols },
  ),
};
