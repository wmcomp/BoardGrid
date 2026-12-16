import { BoardGrid } from '../../../components/BoardGrid';
import { GroupHeader } from '../../components/GroupHeader';
import { Icon } from '../../components/Icon';
import { WidgetView } from '../../components/WidgetView';
import { rowHeight } from './constant';
import { useDashboard } from './context';

export function DashboardCanvas() {
  const {
    current: { days, grid },
    editing,
    collapsedGroups,
    setCollapsedGroups,
    cols,
    gap,
    layouts,
    canDrop,
    canvas,
    commitLayout,
    openDialog,
  } = useDashboard();
  if (!layouts.length) {
    return (
      <div className="empty">
        <Icon name="dynamic" size={34} />
        <h2>На дашборде пока нет виджетов</h2>
        {editing && (
          <button
            className="btn"
            data-card-action=""
            onClick={() => openDialog('catalog')}
            type="button"
          >
            Выбрать первый виджет
          </button>
        )}
      </div>
    );
  }
  return (
    <BoardGrid
      autoGrowGroups={grid.autoGrowGroups}
      autoPlaceOnDrop={grid.autoPlaceOnDrop}
      canDrop={canDrop}
      className={editing ? 'canvas editing' : 'canvas'}
      collapsedGroups={collapsedGroups}
      collapsibleGroups
      cols={cols}
      containerRef={canvas}
      customHandle
      gap={gap}
      getItemLabel={({ payload, title }) =>
        payload ? `«${payload.name}»` : `группы «${title}»`
      }
      layouts={layouts}
      onChange={commitLayout}
      onCollapsedGroupsChange={setCollapsedGroups}
      preventCollision={grid.preventCollision}
      readOnly={!editing}
      renderGroupHeader={(item, state) => (
        <GroupHeader
          {...state}
          item={item}
          onEdit={editing ? () => openDialog({ cardId: item.i }) : undefined}
        />
      )}
      renderItem={(item) => (
        <WidgetView
          days={days}
          item={item}
          onEdit={editing ? () => openDialog({ cardId: item.i }) : undefined}
        />
      )}
      rowHeight={rowHeight}
      showResizeHandles={grid.resizable}
      verticalCompact={grid.verticalCompact}
      virtualize={grid.virtualize}
    />
  );
}
