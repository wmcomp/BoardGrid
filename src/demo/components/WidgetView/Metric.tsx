import { useId } from 'react';
import type { Period } from '../../model/dashboard';
import { salesByPeriod } from '../../model/sales';
import { Icon } from '../Icon';
import { metricChanges, trends } from './constant';
import { amount } from './format';

export function Metric({
  kind,
  days,
}: {
  kind: keyof typeof trends;
  days: Period;
}) {
  const fill = useId();
  const { revenue, orders, growth, orderGrowth, conversion } =
    salesByPeriod[days];
  const metrics = {
    average: {
      delta: (100 * (growth - orderGrowth)) / (100 + orderGrowth),
      value: amount(Math.round(revenue / orders)),
    },
    conversion,
    orders: { delta: orderGrowth, value: orders.toLocaleString('ru-RU') },
    revenue: { delta: growth, value: amount(revenue) },
  };
  const { value, delta } = metrics[kind];
  const direction = delta > 0 ? 'positive' : delta < 0 ? 'negative' : 'neutral';
  const { icon, label } = metricChanges[direction];
  return (
    <div className="metric">
      <strong>{value}</strong>
      <div className="metric-footer">
        <span className={direction} title="Изменение к предыдущему периоду">
          {icon && <Icon name={icon} size={14} />}
          <span className="visually-hidden">{label} </span>
          {Math.abs(delta).toLocaleString('ru-RU', {
            maximumFractionDigits: 1,
          })}
          %
        </span>
        <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 42">
          <defs>
            <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".24" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <path d={`${trends[kind]}V42H0Z`} fill={`url(#${fill})`} />
          <path
            d={trends[kind]}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
    </div>
  );
}
