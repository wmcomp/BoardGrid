import { type Metric, metrics } from '../../model/GridExample';
import { Icon } from '../Icon';
import css from './style.module.css';

export function ExampleMetric({ kind }: Metric) {
  const { name, value } = metrics[kind];
  return (
    <article className={css.metric} data-metric={kind}>
      <h2>
        <span>
          <Icon name={kind} size={17} />
        </span>
        {name}
      </h2>
      <strong>{value}</strong>
    </article>
  );
}
