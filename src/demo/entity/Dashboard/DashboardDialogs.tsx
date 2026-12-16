import { Dialog } from '../../components/Dialog';
import { GroupForm } from '../../components/GroupForm';
import { WidgetCatalog } from '../../components/WidgetCatalog';
import { CardSettings } from './CardSettings';
import { useDashboard } from './context';
import { DashboardSettings } from './DashboardSettings';
import { GridSettings } from './GridSettings';
import { inTabOrder } from './useCardFocus';

export function DashboardDialogs() {
  const {
    add,
    addGroup,
    collapsedGroups,
    current: { items, grid },
    dialog,
    layouts,
    closeDialog,
  } = useDashboard();

  function fallbackFocus() {
    const actions = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-card-action]'),
    );
    if (typeof dialog !== 'object') return actions[0];
    const moved = actions.find(
      (button) => button.dataset.cardAction === dialog.cardId,
    );
    if (moved) return moved;
    // The virtual window does not contain every action. useCardFocus
    // restores the original Tab position once the new row has mounted.
    if (grid.virtualize && actions[0]?.dataset.cardAction !== '') return;

    // Deletion or ungrouping leaves the next control in the old Tab position.
    const cards = inTabOrder(items, collapsedGroups);
    const index = cards.findIndex((item) => item.i === dialog.cardId);
    return actions[index] ?? actions[actions.length - 1];
  }

  switch (dialog) {
    case undefined:
      return null;
    case 'catalog':
      return (
        <Dialog
          close={closeDialog}
          fallbackFocus={fallbackFocus}
          title="Добавить виджет"
        >
          <WidgetCatalog onAdd={add} />
        </Dialog>
      );
    case 'group':
      return (
        <Dialog close={closeDialog} title="Новая группа">
          <GroupForm items={layouts} onCreate={addGroup} />
        </Dialog>
      );
    case 'grid':
      return (
        <Dialog close={closeDialog} title="Настройки сетки">
          <GridSettings />
        </Dialog>
      );
    case 'settings':
      return (
        <Dialog close={closeDialog} title="Настройки дашборда">
          <DashboardSettings />
        </Dialog>
      );
  }

  const card =
    items.find((item) => item.i === dialog.cardId) ??
    items
      .flatMap((item) => item.children ?? [])
      .find((child) => child.i === dialog.cardId);
  if (!card) return null;

  return (
    <Dialog
      close={closeDialog}
      fallbackFocus={fallbackFocus}
      title={card.children ? 'Настройки группы' : 'Настройки виджета'}
    >
      <CardSettings card={card} />
    </Dialog>
  );
}
