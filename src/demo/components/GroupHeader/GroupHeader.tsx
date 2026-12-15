import { BoardDragHandle } from '../../../components/BoardGrid';
import type { Card } from '../../model/dashboard';
import { Icon } from '../Icon';

export function GroupHeader({
  item,
  onEdit,
}: {
  item: Card;
  onEdit?: () => void;
}) {
  const title = String(item.title);
  return (
    <header className="group-header">
      <Icon name="folder" size={20} />
      <h2 title={title}>{title}</h2>
      <span className="group-count">{item.children?.length}</span>
      {onEdit && (
        <div className="widget-controls">
          {item.static ? (
            <Icon name="lock" size={15} />
          ) : (
            <BoardDragHandle aria-label={`Переместить группу «${title}»`} />
          )}
          <button
            aria-label={`Настроить группу «${title}»`}
            className="icon-button"
            data-card-action={item.i}
            onClick={onEdit}
            title="Настроить группу"
            type="button"
          >
            <Icon name="more" size={19} />
          </button>
        </div>
      )}
    </header>
  );
}
