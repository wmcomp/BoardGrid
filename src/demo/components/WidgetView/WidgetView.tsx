import { BoardDragHandle } from '../../../components/BoardGrid';
import type { Card, Period } from '../../model/dashboard';
import { Icon } from '../Icon';
import { trends } from './constant';
import { WidgetBody } from './WidgetBody';
import './Charts.css';

export function WidgetView({
  item,
  days,
  onEdit,
}: {
  item: Card;
  days: Period;
  onEdit?: () => void;
}) {
  if (!item.payload) return null;
  const { kind, name } = item.payload;
  const small = kind in trends;
  return (
    <article className={small ? 'widget summary' : 'widget'} data-kind={kind}>
      <header>
        {small && (
          <span className="icon-tile">
            <Icon name={kind} size={19} />
          </span>
        )}
        <h2 title={name}>{name}</h2>
        {onEdit && (
          <div className="widget-controls">
            {item.static ? (
              <Icon name="lock" size={15} />
            ) : (
              <BoardDragHandle aria-label={`Переместить «${name}»`} />
            )}
            <button
              aria-label={`Настроить «${name}»`}
              className="icon-button"
              data-card-action={item.i}
              onClick={onEdit}
              title="Настроить виджет"
              type="button"
            >
              <Icon name="more" size={19} />
            </button>
          </div>
        )}
      </header>
      <WidgetBody days={days} kind={kind} />
    </article>
  );
}
