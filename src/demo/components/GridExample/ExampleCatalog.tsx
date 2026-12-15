import {
  catalog,
  catalogType,
  type Metric,
  metrics,
} from '../../model/GridExample';
import { Icon } from '../Icon';
import css from './style.module.css';

export function ExampleCatalog({
  onAdd,
}: {
  onAdd: (kind: Metric['kind']) => void;
}) {
  return (
    <section aria-label="Каталог" className={css.catalog}>
      <div>
        <h2>Каталог</h2>
        <p>Перетащите карточку или нажмите на неё.</p>
      </div>
      <div className={css.choices}>
        {catalog.map((kind) => (
          <button
            aria-label={`Добавить «${metrics[kind].name}»`}
            className="btn"
            data-example-catalog={kind}
            draggable
            key={kind}
            onClick={() => onAdd(kind)}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'copy';
              event.dataTransfer.setData(catalogType(kind), kind);
            }}
            type="button"
          >
            <Icon name={kind} />
            {metrics[kind].name}
            <Icon name="plus" size={16} />
          </button>
        ))}
      </div>
    </section>
  );
}
