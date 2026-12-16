import type { MetricKind, Period } from '../../model/dashboard';
import { salesByPeriod } from '../../model/sales';

export function amount(n: number) {
  return `${n.toLocaleString('ru-RU')} ₽`;
}

export function formatMetric(kind: MetricKind, days: Period, sample?: number) {
  const sales = salesByPeriod[days];
  const { growth, orderGrowth } = sales;
  const orders = sample
    ? Math.round(((640 + ((sample * 137) % 1800)) * days) / 30)
    : sales.orders;
  const revenue = sample
    ? orders * (2150 + ((sample * 53) % 1200))
    : sales.revenue;
  const visits = sample ? orders * (19 + (sample % 17)) + 317 : sales.visits;
  const pending = Math.round(orders * 0.16);
  const returns = Math.round(orders * 0.03);

  function count(value: number, delta: number) {
    return { delta, value: value.toLocaleString('ru-RU') };
  }

  switch (kind) {
    case 'revenue':
      return { delta: growth, value: amount(revenue) };
    case 'orders':
      return count(orders, orderGrowth);
    case 'average':
      return {
        delta: (100 * (growth - orderGrowth)) / (100 + orderGrowth),
        value: amount(Math.round(revenue / orders)),
      };
    case 'conversion':
      return {
        delta: sales.conversion.delta,
        value: (orders / visits).toLocaleString('ru-RU', {
          maximumFractionDigits: 2,
          style: 'percent',
        }),
      };
    case 'visits':
      return count(visits, 6.8);
    case 'customers':
      return count(Math.round(orders * 0.78), orderGrowth);
    case 'products':
      return count(Math.round(orders * 2.4), growth);
    case 'delivered':
      return count(orders - pending - returns, orderGrowth);
    case 'pending':
      return count(pending, -1.5);
    case 'returns':
      return count(returns, -2.1);
  }
}
