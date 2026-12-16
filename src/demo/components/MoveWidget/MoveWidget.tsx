import {
  type Card,
  positionHints,
  widgetDestinations,
} from '../../model/dashboard';
import { Icon } from '../Icon';

export function MoveWidget({
  items,
  card,
  cols,
  canDrop,
  onMove,
  preventCollision,
  verticalCompact,
}: {
  items: Card[];
  card: Card;
  cols: number;
  canDrop: (next: Card[]) => boolean;
  onMove: (next: Card[]) => void;
  preventCollision: boolean;
  verticalCompact: boolean;
}) {
  const destinations = widgetDestinations(
    items,
    card,
    cols,
    canDrop,
    verticalCompact,
    preventCollision,
  );
  if (!destinations.length) return null;
  const hint = positionHints(items.filter((item) => item.children));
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
          {target ? `В группу «${target.title}»${hint(target)}` : 'На дашборд'}
          {disabled && <small>Нет места</small>}
        </button>
      ))}
    </div>
  );
}
