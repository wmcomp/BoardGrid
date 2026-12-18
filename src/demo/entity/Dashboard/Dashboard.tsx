import { clsx } from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { DemoHeader } from '../../components/DemoHeader';
import { GridSettings } from '../../components/GridSettings';
import { Icon } from '../../components/Icon';
import { appendGroups, canGroupWidgets } from '../../model/dashboard';
import { rowHeight } from './constant';
import { useDashboard } from './context';
import { DashboardCatalog } from './DashboardCatalog';
import { DashboardDialogs } from './DashboardDialogs';
import { DashboardStorageNotice } from './DashboardStorageNotice';
import { DashboardToolbar } from './DashboardToolbar';
import { DashboardTools } from './DashboardTools';
import { DashboardViewport } from './DashboardViewport';

export function Dashboard() {
  const {
    current,
    canvas,
    containerRef,
    editing,
    groupExisting,
    needsReset,
    resetCount,
    saveFailed,
    openDialog,
    commit,
    setEditing,
  } = useDashboard();
  const modeButton = useRef<HTMLButtonElement>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { grid, items } = current;
  useLayoutEffect(() => {
    // Opening via the header moves keyboard focus. Initial render leaves it alone.
    if (panelOpen && trigger.current === document.activeElement)
      panel.current?.focus({ preventScroll: true });
  }, [panelOpen]);

  // On phones the catalog and navigation can push every card behind the
  // settings sheet. Reveal the first rows without moving a scrolled board.
  useLayoutEffect(() => {
    const sheet = panel.current;
    const board = canvas.current;
    if (
      !sheet?.contains(document.activeElement) ||
      !board ||
      getComputedStyle(sheet).position !== 'fixed'
    )
      return;
    const bottom = sheet.getBoundingClientRect().top;
    const preview = Math.min(rowHeight * 3, bottom * 0.55);
    const delta = board.getBoundingClientRect().top + preview - bottom;
    if (delta > 0) document.documentElement.scrollTop += delta;
  });

  function closePanel(keyboard: boolean) {
    setPanelOpen(false);
    trigger.current?.focus({ preventScroll: true });
    // The trigger can move up a row when the header regains the full width.
    if (keyboard) document.documentElement.scrollTop = 0;
  }
  return (
    <div className={clsx('dashboard', panelOpen && 'with-grid-settings')}>
      <DemoHeader
        notice={
          (needsReset || saveFailed) && (
            <DashboardStorageNotice fallbackFocus={() => modeButton.current} />
          )
        }
        settings={
          <>
            <button
              aria-controls={panelOpen ? 'grid-settings' : undefined}
              aria-expanded={panelOpen}
              className="btn"
              onClick={() => setPanelOpen(!panelOpen)}
              ref={trigger}
              type="button"
            >
              <Icon name="sliders" />
              Настройки сетки
            </button>
            {editing && (
              <button
                aria-pressed={grid.showCatalog}
                className="btn catalog-toggle"
                onClick={() =>
                  commit({
                    ...current,
                    grid: { ...grid, showCatalog: !grid.showCatalog },
                  })
                }
                type="button"
              >
                <Icon name="board" />
                Каталог
              </button>
            )}
          </>
        }
      >
        <DashboardTools />
        <button
          className="btn"
          onClick={() => setEditing(!editing)}
          ref={modeButton}
          type="button"
        >
          <Icon name={editing ? 'eye' : 'edit'} />
          {editing ? 'Просмотр' : 'Редактировать'}
        </button>
      </DemoHeader>
      {panelOpen && (
        <GridSettings
          canGroup={canGroupWidgets(items)}
          close={closePanel}
          editing={editing}
          grid={grid}
          onAdd={(groups, size) =>
            commit({ ...current, items: appendGroups(items, groups, size) })
          }
          onChange={(grid) => commit({ ...current, grid })}
          onEdit={setEditing}
          onGroup={groupExisting}
          onReset={() => openDialog('reset')}
          ref={panel}
          resetCount={resetCount}
        />
      )}
      <main className="shell" ref={containerRef}>
        <div className="toolbar">
          <div className="heading">
            <h1>{current.title}</h1>
            {editing && (
              <button
                aria-label="Настройки дашборда"
                className="icon-button"
                onClick={() => openDialog('settings')}
                title="Настройки дашборда"
                type="button"
              >
                <Icon name="edit" size={17} />
              </button>
            )}
          </div>
          <DashboardToolbar />
        </div>
        {editing && grid.showCatalog && <DashboardCatalog />}
        <DashboardViewport />
        <footer>
          Демонстрационные данные ·{' '}
          <a href="./storybook/">Примеры кода в Storybook</a>
        </footer>
      </main>
      <DashboardDialogs />
    </div>
  );
}
