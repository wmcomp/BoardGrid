import { useId } from 'react';
import type { MetricKind, Period } from '../../model/dashboard';
import { Icon } from '../Icon';
import { metricChanges, trends } from './constant';
import { formatMetric } from './format';

export function Metric({
  kind,
  days,
  sample,
}: {
  kind: MetricKind;
  sample?: number;
  days: Period;
}) {
  const fill = useId();
  const { value, delta } = formatMetric(kind, days, sample);
  const trend =
    kind === 'revenue' || kind === 'average'
      ? trends[kind]
      : delta < 0
        ? trends.conversion
        : trends.orders;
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
          <path d={`${trend}V42H0Z`} fill={`url(#${fill})`} />
          <path
            d={trend}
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
