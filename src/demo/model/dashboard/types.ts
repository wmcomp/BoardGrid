import type { LayoutItem } from '../../../components/BoardGrid';
import type { catalog, defaultGrid, periods } from './constant';

export type Period = (typeof periods)[number];
export type Kind = keyof typeof catalog;
export type Position = Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>;
export type Widget = { kind: Kind; name: string; compact?: Position };
export type Card = LayoutItem<Widget> & { compact?: Position };
export type Dashboard = {
  title: string;
  days: Period;
  items: Card[];
  grid: typeof defaultGrid;
};

export type History = {
  past: Dashboard[];
  current: Dashboard;
  future: Dashboard[];
};
