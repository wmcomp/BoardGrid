import { useId, useState } from 'react';
import type { Period } from '../../model/dashboard';
import { salesByPeriod } from '../../model/sales';
import { dailyLimit, dateTicks, revenueTicks } from './constant';
import { curve, dateLabel, distribute, revenuePoint } from './revenue';

export function RevenueChart({ days }: { days: Period }) {
  const gradient = useId();
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const active = hovered ?? selected;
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
  const selectedIndex = Math.min(selected ?? last, last);
  const index = Math.min(active ?? last, last);
  const position = `${(index / last) * 100}%`;
  const selection = revenuePoint(selectedIndex, interval, amounts, baseline);
  const preview =
    index === selectedIndex
      ? selection
      : revenuePoint(index, interval, amounts, baseline);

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
          aria-valuetext={`${selection.date}, ${selection.value}, предыдущий период ${selection.comparison}`}
          max={last}
          min={0}
          onBlur={() => {
            setHovered(null);
            setSelected(null);
          }}
          onChange={(event) => {
            setHovered(null);
            setSelected(event.currentTarget.valueAsNumber);
          }}
          onFocus={() => {
            setHovered(null);
            setSelected(selectedIndex);
          }}
          onKeyDown={() => setHovered(null)}
          onPointerDown={(event) => {
            setHovered(null);
            // Touch sliders may change without taking focus. Blur dismisses the tip.
            if (event.pointerType === 'touch')
              event.currentTarget.focus({ preventScroll: true });
          }}
          onPointerLeave={() => setHovered(null)}
          onPointerMove={(event) => {
            if (event.pointerType === 'touch' || event.buttons) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (!rect.width) return;
            const ratio = (event.clientX - rect.left) / rect.width;
            setHovered(Math.round(Math.max(0, Math.min(1, ratio)) * last));
          }}
          type="range"
          value={selectedIndex}
        />
        {active !== null && (
          <>
            <span className="revenue-marker" style={{ left: position }} />
            <div
              aria-hidden="true"
              className="revenue-tip"
              style={{ left: `clamp(73px, ${position}, 100% - 73px)` }}
            >
              {preview.date}
              <strong>{preview.value}</strong>
              <span>Ранее {preview.comparison}</span>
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
