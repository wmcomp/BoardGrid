import { type Card, widgetDestinations } from '../../model/dashboard';
import { Icon } from '../Icon';

export function MoveWidget({
  items,
  card,
  cols,
  canDrop,
  onMove,
}: {
  items: Card[];
  card: Card;
  cols: number;
  canDrop: (next: Card[]) => boolean;
  onMove: (next: Card[]) => void;
}) {
  const destinations = widgetDestinations(items, card, cols, canDrop);
  if (!destinations.length) return null;
  return (
    <div className="settings destinations">
      <h3>Переместить</h3>
      {destinations.map(({ disabled, next, target }) => (
        <button
          disabled={disabled}
          key={target?.i ?? ''}
          onClick={() => onMove(next)}
          type="button"
        >
          <Icon name={target ? 'folder' : 'board'} />
          {target ? `В группу «${target.title}»` : 'На дашборд'}
          {disabled && <small>Нет места</small>}
        </button>
      ))}
    </div>
  );
}
