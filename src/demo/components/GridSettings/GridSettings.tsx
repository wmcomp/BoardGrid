import { displayOptions, editOptions, GridOption } from '../GridOption';
import { Icon } from '../Icon';
import { BatchFields } from './BatchFields';
import { LayoutOptions } from './LayoutOptions';
import { Overscan } from './Overscan';
import type { GridSettingsProps } from './types';

export function GridSettings({
  ref,
  resetCount,
  grid,
  editing,
  canGroup,
  close,
  onChange,
  onEdit,
  onGroup,
  onAdd,
  onReset,
}: GridSettingsProps) {
  return (
    <aside
      aria-labelledby="grid-settings-title"
      className="grid-settings"
      id="grid-settings"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) close(true);
      }}
      ref={ref}
      tabIndex={-1}
    >
      <header>
        <Icon name="sliders" size={19} />
        <h2 id="grid-settings-title">Настройки сетки</h2>
        <button
          aria-label="Свернуть настройки сетки"
          className="icon-button"
          onClick={(event) => close(event.detail === 0)}
          title="Свернуть настройки сетки"
          type="button"
        >
          <Icon name="down" />
        </button>
      </header>
      <div className="grid-options">
        <fieldset disabled={!editing}>
          <legend>Раскладка</legend>
          <LayoutOptions grid={grid} onChange={onChange} />
          <button
            className="btn group-existing"
            disabled={!canGroup}
            onClick={() => {
              // This button becomes disabled once all eligible cards are grouped.
              ref.current?.focus({ preventScroll: true });
              onGroup();
            }}
            title="Распределить свободные виджеты по группам «Финансы» и «Заказы и каналы»"
            type="button"
          >
            <Icon name="folderPlus" size={17} />
            Сгруппировать виджеты
          </button>
        </fieldset>
        <fieldset>
          <legend>Отображение и прокрутка</legend>
          {displayOptions.map(({ key, ...option }) => (
            <GridOption
              {...option}
              checked={grid[key]}
              key={key}
              onChange={(checked) => onChange({ ...grid, [key]: checked })}
            />
          ))}
          <GridOption
            checked={grid.virtualize}
            description="Загружать только видимые и соседние строки."
            label="Виртуализация"
            onChange={(virtualize) => onChange({ ...grid, virtualize })}
          />
          <Overscan
            disabled={!grid.virtualize}
            key={resetCount}
            onChange={(overscan) => onChange({ ...grid, overscan })}
            value={grid.overscan}
          />
        </fieldset>
        <fieldset>
          <legend>Управление</legend>
          <GridOption
            checked={!editing}
            description="Скрыть ручки и отключить редактирование доски."
            label="Только просмотр"
            onChange={(readOnly) => onEdit(!readOnly)}
          />
          {editOptions.map(({ key, ...option }) => (
            <GridOption
              {...option}
              checked={grid[key]}
              disabled={
                !editing ||
                (key === 'autoGrowGroupsOnResize' && !grid.resizable)
              }
              key={key}
              onChange={(checked) => onChange({ ...grid, [key]: checked })}
            />
          ))}
        </fieldset>
        <fieldset>
          <legend>Демонстрационные данные</legend>
          <BatchFields disabled={!editing} key={resetCount} onAdd={onAdd} />
        </fieldset>
        {editing && (
          <button
            aria-haspopup="dialog"
            className="btn danger"
            onClick={onReset}
            type="button"
          >
            <Icon name="reset" size={17} />
            Сброс дашборда
          </button>
        )}
      </div>
    </aside>
  );
}
