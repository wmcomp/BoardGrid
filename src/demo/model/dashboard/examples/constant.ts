import { createLayout } from '../../../../components/BoardGrid';
import { defaultGrid } from '../../grid';
import { widget } from '../cards';
import { desktopCols, initialKinds } from '../constant';
import type { Dashboard } from '../types';

export const example: Dashboard = {
  days: 30,
  grid: defaultGrid,
  items: createLayout(
    initialKinds.map((kind) => widget(kind, kind)),
    { cols: desktopCols },
  ),
  title: 'Обзор продаж',
};
