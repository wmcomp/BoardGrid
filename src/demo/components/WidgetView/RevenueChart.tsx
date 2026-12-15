import { useId, useState } from 'react';
import type { Period } from '../../model/dashboard';
import { salesByPeriod } from '../../model/sales';
import { dailyLimit, dateTicks, revenueTicks } from './constant';
import { amount } from './format';
import { curve, dateLabel, distribute } from './revenue';

export function RevenueChart({ days }: { days: Period }) {
  const gradient = useId();
  const [active, setActive] = useState<number | null>(null);
  const { growth, revenue, current, previous } = salesByPeriod[days];
  const amounts = distribute(current, revenue);
  const baseline = distribute(
    previous,
    Math.round(revenue / (1 + growth / 100)),
  );
  const interval = days / amounts.length;
  const limit = dailyLimit * interval;
  const line = curve(amounts, limit);
  const last = amounts.length - 1;
  const index = Math.min(active ?? last, last);
  const position = `${(index / last) * 100}%`;
  const offset = (last - index) * interval;
  const date =
    interval === 1
      ? dateLabel(offset)
      : `${dateLabel(offset + interval - 1)} – ${dateLabel(offset)}`;
  const value = amount(amounts[index]);
  const comparison = amount(baseline[index]);

  return (
    <div className="revenue-chart">
      <div className="revenue-legend">
        <span>Текущий период</span>
        <span>Предыдущий период</span>
      </div>
      <div className="revenue-plot">
        {revenueTicks.map((tick) => (
          <div
            className="revenue-rule"
            key={tick}
            style={{ bottom: `${tick}%` }}
          >
            <span>{tick ? `${(limit * tick) / 100000} тыс. ₽` : '0'}</span>
          </div>
        ))}
        {dateTicks.map((tick) => (
          <span
            className="revenue-date"
            key={tick}
            style={{ left: `${tick * 100}%` }}
          >
            {dateLabel((last - Math.round(tick * last)) * interval)}
          </span>
        ))}
        <svg
          aria-hidden="true"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#385bf6" stopOpacity=".21" />
              <stop offset="1" stopColor="#385bf6" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path d={`${line} V100 H0 Z`} fill={`url(#${gradient})`} />
          <path
            d={curve(baseline, limit)}
            fill="none"
            stroke="#b7c4db"
            strokeDasharray="5 5"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            fill="none"
            stroke="#385bf6"
            strokeWidth="2.8"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <input
          aria-label="Выручка по датам"
          aria-valuetext={`${date}, ${value}, предыдущий период ${comparison}`}
          max={last}
          min={0}
          onBlur={() => setActive(null)}
          onChange={(event) => setActive(event.currentTarget.valueAsNumber)}
          onFocus={() => setActive(index)}
          onPointerDown={(event) => {
            // Touch sliders may change without taking focus. Blur dismisses the tip.
            if (event.pointerType === 'touch')
              event.currentTarget.focus({ preventScroll: true });
          }}
          onPointerLeave={(event) => {
            // Touch emits pointerleave as soon as the finger lifts.
            if (event.pointerType !== 'touch') setActive(null);
          }}
          onPointerMove={(event) => {
            if (event.pointerType === 'touch') return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (!rect.width) return;
            const ratio = (event.clientX - rect.left) / rect.width;
            setActive(Math.round(Math.max(0, Math.min(1, ratio)) * last));
          }}
          type="range"
          value={index}
        />
        {active !== null && (
          <>
            <span className="revenue-marker" style={{ left: position }} />
            <div
              aria-hidden="true"
              className="revenue-tip"
              style={{ left: `clamp(73px, ${position}, 100% - 73px)` }}
            >
              {date}
              <strong>{value}</strong>
              <span>Ранее {comparison}</span>
            </div>
          </>
        )}
        <span
          className="revenue-dot"
          style={{
            bottom: `${(amounts[index] / limit) * 100}%`,
            left: position,
          }}
        />
      </div>
    </div>
  );
}
