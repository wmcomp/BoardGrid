import { clsx } from 'clsx';
import {
  BoardGrid,
  type BoardInteractionEvent,
} from '../../../components/BoardGrid';
import { GridBackground } from '../../../components/GridBackground';
import { GroupHeader } from '../../components/GroupHeader';
import { Icon } from '../../components/Icon';
import { WidgetView } from '../../components/WidgetView';
import {
  catalogItem,
  catalogSelector,
  type Widget,
} from '../../model/dashboard';
import { gridPolicy } from '../../model/grid';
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
    feedback,
    layouts,
    canDrop,
    canvas,
    commitLayout,
    openDialog,
  } = useDashboard();
  const catalog = editing && grid.showCatalog;
  const dragHeading = editing && grid.dragHeading;
  function report({
    item,
    mode,
    handle,
    cancelled,
  }: BoardInteractionEvent<Widget>) {
    const detail = handle
      ? `размер ${item.w} × ${item.h}`
      : `столбец ${item.x + 1}, строка ${item.y + 1}`;
    feedback.current?.({
      detail: cancelled ? undefined : detail,
      keyboard: mode === 'keyboard',
      text: cancelled
        ? 'Действие отменено'
        : (item.payload?.name ?? String(item.title)),
    });
  }
  if (!layouts.length && !catalog) {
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
    <BoardGrid<Widget>
      {...gridPolicy(grid)}
      autoGrowGroups={grid.autoGrowGroups}
      autoGrowGroupsOnResize={grid.autoGrowGroupsOnResize && grid.resizable}
      autoPlaceOnDrop={grid.autoPlaceOnDrop}
      background={
        grid.background && <GridBackground color="#dce5f8" variant="cells" />
      }
      canDrop={canDrop}
      className={clsx(
        'canvas',
        editing && 'editing',
        dragHeading && 'drag-heading',
        !layouts.length && 'drop-empty',
      )}
      collapsedGroups={collapsedGroups}
      collapsibleGroups
      cols={cols}
      containerRef={canvas}
      customHandle
      dragHandle={dragHeading ? '[data-board-drag], h2' : undefined}
      dragThreshold={dragHeading ? 8 : undefined}
      dropConfig={
        catalog
          ? { item: catalogItem, touchSource: catalogSelector }
          : undefined
      }
      gap={gap}
      getItemLabel={({ payload, title }) =>
        payload ? `«${payload.name}»` : `группы «${title}»`
      }
      layoutKey={String(cols)}
      layouts={layouts}
      onChange={commitLayout}
      onCollapsedGroupsChange={setCollapsedGroups}
      onDrag={report}
      onDragStart={report}
      onDragStop={report}
      onDrop={({ item }) =>
        feedback.current?.({
          keyboard: false,
          text: `Добавлен виджет «${item.payload?.name}»`,
        })
      }
      onResize={report}
      onResizeStart={report}
      onResizeStop={report}
      positionStrategy={grid.transform ? 'transform' : 'absolute'}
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
      styleless={grid.styleless}
      virtualize={grid.virtualize && { overscan: grid.overscan }}
    />
  );
}
