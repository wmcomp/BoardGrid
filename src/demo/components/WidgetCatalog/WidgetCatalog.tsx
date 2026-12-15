import { catalog, type Kind, kinds } from '../../model/dashboard';
import { Icon } from '../Icon';

export function WidgetCatalog({ onAdd }: { onAdd: (kind: Kind) => void }) {
  return (
    <div className="catalog">
      {kinds.map((kind) => (
        <button
          data-kind={kind}
          key={kind}
          onClick={() => onAdd(kind)}
          type="button"
        >
          <span className="icon-tile">
            <Icon name={kind} />
          </span>
          {catalog[kind]}
        </button>
      ))}
    </div>
  );
}
