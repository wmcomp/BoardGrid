import { type Metric, metrics } from '../../model/VirtualExample';
import { Icon } from '../Icon';
import { numberFormat } from './constant';
import css from './style.module.css';

export function VirtualMetric({ kind, number, value }: Metric) {
  const { name, icon, unit } = metrics[kind];
  return (
    <article
      className="widget summary"
      data-kind={icon}
      data-virtual-widget={number}
    >
      <header className={css.header}>
        <span className="icon-tile">
          <Icon name={icon} size={16} />
        </span>
        <h3>{name}</h3>
      </header>
      <strong className={css.value}>
        {numberFormat.format(value)}
        {unit}
      </strong>
      <span className={css.number}>№{number}</span>
    </article>
  );
}
