import { getDisplayRow } from '../../../components/BoardGrid';
import { GroupJump } from '../../components/GroupJump';
import { Icon } from '../../components/Icon';
import { rowHeight } from './constant';
import { useDashboard } from './context';
import { DashboardCanvas } from './DashboardCanvas';
import { MountedCounts } from './MountedCounts';
import { useVirtualScroll } from './useVirtualScroll';
import css from './viewport.module.css';

export function DashboardViewport() {
  const { current, commit, layouts, collapsedGroups, gap, editing } =
    useDashboard();
  const { grid } = current;
  const { contained } = grid;
  const showOnPage = grid.showStats || grid.virtualize;
  const showPanel = showOnPage || contained;
  const { scrollTo, toolbar, viewport } = useVirtualScroll(
    showPanel,
    contained,
  );
  const groups = layouts.filter((item) => item.children);
  const widgetCount = layouts.reduce(
    (total, item) => total + (item.children?.length ?? 1),
    0,
  );

  function switchScroll(contained: boolean) {
    // Switching to page scrolling can remove the radio button itself.
    if (!contained && !showOnPage)
      viewport.current?.focus({ preventScroll: true });
    commit({ ...current, grid: { ...grid, contained } });
  }

  return (
    <>
      {showPanel && (
        <div className={css.toolbar} ref={toolbar}>
          <fieldset className={css.mode}>
            <legend>Прокрутка</legend>
            <div>
              <label>
                <input
                  checked={contained}
                  name="scroll"
                  onChange={() => switchScroll(true)}
                  type="radio"
                />
                В блоке
              </label>
              <label>
                <input
                  checked={!contained}
                  name="scroll"
                  onChange={() => switchScroll(false)}
                  type="radio"
                />
                На странице
              </label>
            </div>
          </fieldset>
          <MountedCounts
            groupCount={groups.length}
            viewport={viewport}
            widgetCount={widgetCount}
          />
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
            {groups.length > 0 && (
              <GroupJump
                groups={groups}
                key={groups.length}
                onJump={(group) => {
                  const row = getDisplayRow(layouts, collapsedGroups, group.y);
                  scrollTo(row * (rowHeight + gap));
                }}
              />
            )}
            <button
              aria-label="В конец"
              className="btn"
              onClick={() => scrollTo('end')}
              title="В конец"
              type="button"
            >
              <span>В конец</span>
              <Icon name="toEnd" />
            </button>
          </div>
        </div>
      )}
      <section
        aria-label={groups.length ? 'Группы карточек' : 'Карточки дашборда'}
        className={showPanel ? css.viewport : undefined}
        data-contained={contained ? '' : undefined}
        data-virtual-board={showPanel ? '' : undefined}
        ref={viewport}
        tabIndex={!editing && contained ? 0 : -1}
      >
        <DashboardCanvas />
      </section>
    </>
  );
}
