import type { Kind, Period } from '../../model/dashboard';
import { Categories } from './Categories';
import { Metric } from './Metric';
import { RecentOrders } from './RecentOrders';
import { RevenueChart } from './RevenueChart';
import { SourcesChart } from './SourcesChart';

export function WidgetBody({ kind, days }: { kind: Kind; days: Period }) {
  switch (kind) {
    case 'dynamic':
      return <RevenueChart days={days} />;
    case 'sources':
      return <SourcesChart days={days} />;
    case 'recent':
      return <RecentOrders />;
    case 'categories':
      return <Categories days={days} />;
    default:
      return <Metric days={days} kind={kind} />;
  }
}
