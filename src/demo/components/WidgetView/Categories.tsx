import type { Period } from '../../model/dashboard';
import { categories, salesByPeriod } from '../../model/sales';
import { amount } from './format';

export function Categories({ days }: { days: Period }) {
  const { revenue, categoryShares: shares } = salesByPeriod[days];
  return (
    <ul className="categories">
      {categories.map((name, i) => (
        <li key={name}>
          <span>
            {name}{' '}
            <strong>{amount(Math.round((revenue * shares[i]) / 100))}</strong>
          </span>
          <div>
            <div style={{ width: `${(shares[i] / shares[0]) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
