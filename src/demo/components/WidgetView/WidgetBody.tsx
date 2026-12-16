import { memo } from 'react';
import type { Kind, Period } from '../../model/dashboard';
import { Categories } from './Categories';
import { Metric } from './Metric';
import { RecentOrders } from './RecentOrders';
import { RevenueChart } from './RevenueChart';
import { SourcesChart } from './SourcesChart';

export const WidgetBody = memo(function WidgetBody({
  kind,
  days,
  sample,
}: {
  kind: Kind;
  days: Period;
  sample?: number;
}) {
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
      return <Metric days={days} kind={kind} sample={sample} />;
  }
});
