import {
  type Card,
  positionHints,
  widgetDestinations,
} from '../../model/dashboard';
import type { GridSettings } from '../../model/grid';
import { Icon } from '../Icon';

export function MoveWidget({
  items,
  card,
  cols,
  canDrop,
  onMove,
  grid,
}: {
  items: Card[];
  card: Card;
  cols: number;
  canDrop: (next: Card[]) => boolean;
  onMove: (next: Card[]) => void;
  grid: GridSettings;
}) {
  const destinations = widgetDestinations(items, card, cols, canDrop, grid);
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
