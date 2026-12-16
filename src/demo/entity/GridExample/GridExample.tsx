import { useCallback, useMemo, useState } from 'react';
import {
  type BoardInteractionEvent,
  type CompactType,
  createLayout,
} from '../../../components/BoardGrid';
import { ResponsiveBoardGrid } from '../../../components/ResponsiveBoardGrid';
import { ExampleCatalog, ExampleMetric } from '../../components/GridExample';
import { GridOption } from '../../components/GridOption';
import { Icon } from '../../components/Icon';
import {
  breakpoints,
  type Collision,
  catalogItem,
  catalogSelector,
  columns,
  droppedKind,
  gaps,
  initialLayouts,
  label,
  type Metric,
  metrics,
  separate,
  type Variant,
} from '../../model/GridExample';
import { additionalOptions, defaultSettings } from './constant';
import css from './style.module.css';

export function GridExample() {
  const [layouts, setLayouts] = useState(initialLayouts);
  const [variant, setVariant] = useState<Variant>('desktop');
  const [width, setWidth] = useState(0);
  const [styleless, setStyleless] = useState(false);
  const [settings, setSettings] = useState(defaultSettings);
  const [compactType, setCompactType] = useState<CompactType>(null);
  const [collision, setCollision] = useState<Collision>('push');
  const [status, setStatus] = useState({ keyboard: false, text: '' });
  const cols = columns[variant];
  const cards = layouts[variant] ?? [];
  const allowOverlap = collision === 'overlap';

  const showStatus = useCallback((text: string, keyboard = false) => {
    setStatus({ keyboard, text });
  }, []);

  function reset() {
    setLayouts(initialLayouts());
    setStyleless(false);
    setSettings(defaultSettings);
    setCompactType(null);
    setCollision('push');
    showStatus('Исходная сетка восстановлена');
  }

  function add(kind: Metric['kind']) {
    const item = catalogItem(kind, cards.length, cols);
    const options = { allowOverlap, cols, compactType };
    // Changing the packing mode updates the board without emitting onChange.
    // Reserve the cells shown on screen before looking for a free slot.
    const visible =
      compactType && !allowOverlap ? createLayout(cards, options) : cards;
    const next = createLayout([...visible, item], options);
    setLayouts({ ...layouts, [variant]: next });
    showStatus(`Добавлена карточка «${metrics[kind].name}»`);
  }

  // Updating the live status during a gesture must not recreate every card.
  const board = useMemo(() => {
    function report({
      item,
      handle,
      cancelled,
      mode,
    }: BoardInteractionEvent<Metric>) {
      const detail = handle
        ? `размер ${item.w} × ${item.h}`
        : `столбец ${item.x + 1}, строка ${item.y + 1}`;
      showStatus(
        cancelled ? 'Действие отменено' : `${label(item)} · ${detail}`,
        mode === 'keyboard',
      );
    }
    return (
      <ResponsiveBoardGrid<Metric>
        allowOverlap={allowOverlap}
        autoPlaceOnDrop={settings.autoPlaceOnDrop}
        breakpoints={breakpoints}
        cols={columns}
        compactType={compactType}
        dropConfig={{
          item(context) {
            const kind = droppedKind(context);
            return kind ? catalogItem(kind, cards.length, context.cols) : false;
          },
          touchSource: catalogSelector,
        }}
        gap={gaps}
        getItemLabel={label}
        layouts={layouts}
        onBreakpointChange={(name) => {
          setVariant(name === 'mobile' ? 'mobile' : 'desktop');
          showStatus('');
        }}
        onChange={setLayouts}
        onDrag={report}
        onDragStart={report}
        onDragStop={report}
        onDrop={({ item }) => showStatus(`Добавлена карточка «${label(item)}»`)}
        onResize={report}
        onResizeStart={report}
        onResizeStop={report}
        onWidthChange={setWidth}
        positionStrategy={settings.transform ? 'transform' : 'absolute'}
        preventCollision={collision === 'prevent'}
        renderItem={({ payload }) => payload && <ExampleMetric {...payload} />}
        rowHeight={50}
        showResizeHandles={settings.resizable}
        styleless={styleless}
        virtualize={settings.virtualize}
      />
    );
  }, [
    allowOverlap,
    cards.length,
    collision,
    compactType,
    layouts,
    settings,
    showStatus,
    styleless,
  ]);

  return (
    <div className={css.example}>
      <div className={css.heading}>
        <h1>Возможности сетки</h1>
        <button
          aria-label="Сбросить пример"
          className="btn"
          onClick={reset}
          title="Сбросить пример"
          type="button"
        >
          <Icon name="reset" />
          <span>Сбросить пример</span>
        </button>
      </div>
      <section aria-label="Параметры примера" className={css.panel}>
        <div className={css.controls}>
          <label>
            Уплотнение
            <select
              disabled={allowOverlap}
              onChange={(event) => {
                const value = event.target.value;
                setCompactType(
                  value === 'vertical' || value === 'horizontal' ? value : null,
                );
              }}
              value={allowOverlap ? 'none' : (compactType ?? 'none')}
            >
              <option value="none">Нет</option>
              <option value="vertical">По вертикали</option>
              <option value="horizontal">По горизонтали</option>
            </select>
            <Icon name="down" size={16} />
          </label>
          <label>
            При столкновении
            <select
              onChange={(event) => {
                const value = event.target.value;
                if (allowOverlap) setLayouts(separate);
                setCollision(
                  value === 'overlap' || value === 'prevent' ? value : 'push',
                );
              }}
              value={collision}
            >
              <option value="push">Сдвигать соседей</option>
              <option value="prevent">Запретить пересечение</option>
              <option value="overlap">Разрешить наложение</option>
            </select>
            <Icon name="down" size={16} />
          </label>
          <label className={css.toggle}>
            <input
              checked={styleless}
              onChange={(event) => setStyleless(event.target.checked)}
              type="checkbox"
            />
            Без встроенных стилей
          </label>
        </div>
        <details className={css.advanced}>
          <summary>Дополнительные настройки</summary>
          <div className={css.options}>
            {additionalOptions.map(({ key, label, description }) => (
              <GridOption
                checked={settings[key]}
                description={description}
                key={key}
                label={label}
                onChange={(checked) =>
                  setSettings((current) => ({ ...current, [key]: checked }))
                }
              />
            ))}
          </div>
        </details>
        <ExampleCatalog onAdd={add} />
      </section>
      <div className={css.info}>
        <span>
          {cols === 6 ? '6 колонок' : '2 колонки'} · {Math.round(width)} px
        </span>
        {/* The grid already announces keyboard steps and cancellation. */}
        <output aria-live={status.keyboard ? 'off' : 'polite'}>
          {status.text ||
            (settings.resizable
              ? 'Потяните за ручку или за угол карточки'
              : 'Потяните за ручку карточки')}
        </output>
      </div>
      <div className={css.board} data-example-board="">
        {board}
      </div>
      <p className={css.note}>
        Узкая и широкая раскладки редактируются отдельно. Изменения действуют до
        выхода из примера.
      </p>
    </div>
  );
}
