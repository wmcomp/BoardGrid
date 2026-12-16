import type { LayoutItem } from '../../../components/BoardGrid';
import type { GridSettings } from '../grid';
import type { catalog, metricKinds, periods } from './constant';

export type MetricKind = (typeof metricKinds)[number];
export type Period = (typeof periods)[number];
export type Kind = keyof typeof catalog;
export type Position = Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>;
export type Widget = {
  kind: Kind;
  name: string;
  sample?: number;
  compact?: Position;
};
export type Card = LayoutItem<Widget> & { compact?: Position };
export type Dashboard = {
  title: string;
  days: Period;
  items: Card[];
  grid: GridSettings;
};

export type History = {
  past: Dashboard[];
  current: Dashboard;
  future: Dashboard[];
};
