import {
  BoardDragHandle,
  type GroupHeaderControls,
  type LayoutItem,
} from '../../../components/BoardGrid';
import { Icon } from '../Icon';

export function GroupHeader<T extends object>({
  collapsed,
  collapsible,
  item,
  onEdit,
  toggle,
}: GroupHeaderControls & {
  item: LayoutItem<T>;
  onEdit?: () => void;
}) {
  const title = String(item.title);
  const action = collapsed ? 'Развернуть группу' : 'Свернуть группу';
  return (
    <header className="group-header">
      {collapsible && (
        <button
          aria-expanded={!collapsed}
          aria-label={`${action} «${title}»`}
          className="icon-button"
          onClick={toggle}
          title={action}
          type="button"
        >
          <Icon name="down" size={20} />
        </button>
      )}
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
