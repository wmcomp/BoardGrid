import { clsx } from 'clsx';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { ResponsiveBoardGrid } from '../../../components/ResponsiveBoardGrid';
import { GroupHeader } from '../../components/GroupHeader';
import { Icon } from '../../components/Icon';
import { VirtualMetric } from '../../components/VirtualMetric';
import { dashboardRowHeight } from '../../model/dashboard';
import {
  breakpoints,
  columns,
  configuredLayouts,
  defaultSettings,
  gap,
  groupCount,
  groupRow,
  initialLayouts,
  label,
  type Metric,
  rowHeight,
  type Variant,
} from '../../model/VirtualExample';
import { MountedCounts } from './MountedCounts';
import css from './style.module.css';
import { useVirtualScroll } from './useVirtualScroll';
import { VirtualSettings } from './VirtualSettings';

export function VirtualExample({
  renderHeader,
}: {
  renderHeader: (settings: ReactNode) => ReactNode;
}) {
  const { pageScroll, resetScroll, scrollTo, switchScroll, toolbar, viewport } =
    useVirtualScroll();
  const jumpForm = useRef<HTMLFormElement>(null);
  const [layouts, setLayouts] = useState(initialLayouts);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [settings, setSettings] = useState(defaultSettings);
  const [variant, setVariant] = useState<Variant>('desktop');
  const configured = useMemo(
    () => configuredLayouts(layouts, settings),
    [layouts, settings],
  );

  return (
    <div className={clsx(css.example, !pageScroll && css.contained)}>
      {renderHeader(
        <VirtualSettings onApply={setSettings} settings={settings} />,
      )}
      <main className={clsx('shell', css.main)}>
        <div className={css.heading}>
          <h1>Виртуализация</h1>
          <button
            aria-label="Сбросить пример"
            className="btn"
            onClick={() => {
              setLayouts(initialLayouts());
              setCollapsedGroups([]);
              setSettings(defaultSettings);
              jumpForm.current?.reset();
              resetScroll();
            }}
            title="Сбросить пример"
            type="button"
          >
            <Icon name="reset" />
            <span>Сбросить пример</span>
          </button>
        </div>
        <div className={css.toolbar} ref={toolbar}>
          <fieldset className={css.mode}>
            <legend>Прокрутка</legend>
            <div>
              <label>
                <input
                  checked={!pageScroll}
                  name="scroll"
                  onChange={() => switchScroll(false)}
                  type="radio"
                />
                В блоке
              </label>
              <label>
                <input
                  checked={pageScroll}
                  name="scroll"
                  onChange={() => switchScroll(true)}
                  type="radio"
                />
                На странице
              </label>
            </div>
          </fieldset>
          <MountedCounts viewport={viewport} />
          <div className={css.tools}>
            <button
              aria-label="В начало"
              className="btn"
              onClick={() => scrollTo(0)}
              title="В начало"
              type="button"
            >
              <Icon name="toStart" />
              <span>В начало</span>
            </button>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const number = Number(
                  new FormData(event.currentTarget).get('group'),
                );
                const row = groupRow(
                  configured,
                  variant,
                  number,
                  settings.verticalCompact,
                  collapsedGroups,
                );
                if (row !== undefined) scrollTo(row * (rowHeight + gap));
              }}
              ref={jumpForm}
            >
              <label>
                Группа
                <input
                  defaultValue={50}
                  max={groupCount}
                  min={1}
                  name="group"
                  required
                  type="number"
                />
              </label>
              <button className="btn primary" type="submit">
                Перейти
              </button>
            </form>
            <button
              aria-label="В конец"
              className="btn"
              onClick={() => scrollTo(viewport.current?.scrollHeight ?? 0)}
              title="В конец"
              type="button"
            >
              <span>В конец</span>
              <Icon name="toEnd" />
            </button>
          </div>
        </div>
        <section
          aria-label="Группы карточек"
          className={css.viewport}
          data-virtual-board=""
          ref={viewport}
          tabIndex={settings.readOnly && !pageScroll ? 0 : undefined}
        >
          <ResponsiveBoardGrid<Metric>
            autoGrowGroups={settings.autoGrowGroups}
            autoGrowGroupsOnResize={settings.resizable}
            autoPlaceOnDrop={settings.autoPlaceOnDrop}
            breakpoints={breakpoints}
            canDrop={(next) =>
              settings.autoPlaceOnDrop && next.every((item) => !!item.children)
            }
            className="canvas"
            collapsedGroupHeight={dashboardRowHeight}
            collapsedGroups={collapsedGroups}
            collapsibleGroups
            cols={columns}
            gap={gap}
            getItemLabel={label}
            layouts={configured}
            onBreakpointChange={(name) =>
              setVariant(name === 'mobile' ? 'mobile' : 'desktop')
            }
            onChange={(_, name, next) =>
              setLayouts((previous) => ({ ...previous, [name]: next }))
            }
            onCollapsedGroupsChange={setCollapsedGroups}
            preventCollision={settings.preventCollision}
            readOnly={settings.readOnly}
            renderGroupHeader={(item, state) => (
              <GroupHeader {...state} item={item} />
            )}
            renderItem={({ payload }) =>
              payload && <VirtualMetric {...payload} />
            }
            rowHeight={rowHeight}
            showResizeHandles={settings.resizable}
            verticalCompact={settings.verticalCompact}
            virtualize={
              settings.virtualize && {
                // Metric content is static. The grid handles group and edit buttons.
                isItemFocusable: () => false,
                overscan: settings.overscan,
              }
            }
          />
        </section>
        <p className={css.note}>
          {settings.readOnly
            ? 'Включён режим просмотра.'
            : 'Перемещайте за ручку вверху. С клавиатуры нажмите Enter, используйте стрелки и снова нажмите Enter.'}{' '}
          {!settings.readOnly &&
            settings.resizable &&
            'Тяните за правый нижний угол карточки или за полоску внизу группы. '}
          Изменения действуют до выхода из примера.
        </p>
      </main>
    </div>
  );
}
