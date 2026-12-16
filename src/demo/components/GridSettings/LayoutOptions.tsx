import type { GridSettings } from '../../model/grid';
import { Icon } from '../Icon';

export function LayoutOptions({
  grid,
  onChange,
}: {
  grid: GridSettings;
  onChange: (grid: GridSettings) => void;
}) {
  const { packing, collision } = grid;
  const overlap = collision === 'overlap';
  return (
    <div className="layout-options">
      <label>
        Уплотнение
        <select
          disabled={overlap}
          onChange={(event) => {
            const value = event.target.value;
            onChange({
              ...grid,
              packing:
                value === 'vertical' ||
                value === 'horizontal' ||
                value === 'wrap'
                  ? value
                  : 'none',
            });
          }}
          value={overlap ? 'none' : packing}
        >
          <option value="none">Нет</option>
          <option value="vertical">По вертикали</option>
          <option value="horizontal">По горизонтали</option>
          <option value="wrap">По строкам</option>
        </select>
        <Icon name="down" size={16} />
      </label>
      <label>
        При столкновении
        <select
          onChange={(event) => {
            const value = event.target.value;
            onChange({
              ...grid,
              collision:
                value === 'overlap' || value === 'prevent' ? value : 'push',
            });
          }}
          value={collision}
        >
          <option value="push">Сдвигать соседей</option>
          <option value="prevent">Запретить пересечение</option>
          <option value="overlap">Разрешить наложение</option>
        </select>
        <Icon name="down" size={16} />
      </label>
      {overlap && (
        <p>
          При наложении уплотнение отключено. При смене режима сетка разнесёт
          карточки по свободным местам.
        </p>
      )}
    </div>
  );
}
