import type { Period } from '../../model/dashboard';
import { salesByPeriod, sources } from '../../model/sales';
import { colors } from './constant';

export function SourcesChart({ days }: { days: Period }) {
  const { orders, sourceShares: shares } = salesByPeriod[days];

  return (
    <div className="sources-chart">
      <div className="sources-ring">
        <svg aria-hidden="true" viewBox="0 0 100 100">
          <g fill="none" strokeWidth="14" transform="rotate(-90 50 50)">
            {shares.map((share, i) => (
              <circle
                cx="50"
                cy="50"
                key={sources[i]}
                pathLength="100"
                r="42"
                stroke={colors[i]}
                strokeDasharray={`${share - 0.8} 100`}
                strokeDashoffset={
                  -0.4 - shares.slice(0, i).reduce((a, b) => a + b, 0)
                }
              >
                <title>{`${sources[i]} · ${share}%`}</title>
              </circle>
            ))}
          </g>
        </svg>
        <strong>{orders.toLocaleString('ru-RU')}</strong>
        <span>заказов</span>
      </div>
      <ul className="sources-legend">
        {sources.map((source, i) => (
          <li key={source}>
            <span style={{ background: colors[i] }} />
            {source}
            <strong>{shares[i]}%</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
