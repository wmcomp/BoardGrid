import { Icon } from '../../components/Icon';
import { MoveWidget } from '../../components/MoveWidget';
import { RenameForm } from '../../components/RenameForm';
import { type Card, editCard, ungroup } from '../../model/dashboard';
import { useDashboard } from './context';

export function CardSettings({ card }: { card: Card }) {
  const { add, canDrop, closeDialog, cols, commitLayout, current, layouts } =
    useDashboard();

  function edit(update: (item: Card) => Card | null) {
    commitLayout(editCard(layouts, card.i, update));
  }

  function rename(name: string) {
    edit((item) =>
      item.payload
        ? { ...item, payload: { ...item.payload, name } }
        : { ...item, title: name },
    );
  }

  return (
    <>
      <RenameForm
        name={card.payload?.name ?? String(card.title)}
        onRename={rename}
        onUnchanged={closeDialog}
      />
      <div className="settings">
        <button
          onClick={() => edit((item) => ({ ...item, static: !item.static }))}
          type="button"
        >
          <Icon name="lock" />
          {card.static ? 'Открепить' : 'Закрепить'}
        </button>
        {card.children ? (
          <button
            onClick={() => commitLayout(ungroup(layouts, card.i))}
            type="button"
          >
            <Icon name={card.children.length ? 'board' : 'trash'} />
            {card.children.length ? 'Разгруппировать' : 'Удалить пустую группу'}
          </button>
        ) : (
          <>
            <button
              onClick={() => card.payload && add(card.payload.kind, card)}
              type="button"
            >
              <Icon name="duplicate" />
              Дублировать
            </button>
            <button
              className="danger"
              onClick={() => edit(() => null)}
              type="button"
            >
              <Icon name="trash" />
              Удалить виджет
            </button>
          </>
        )}
      </div>
      {!card.children && (
        <MoveWidget
          canDrop={canDrop}
          card={card}
          cols={cols}
          items={layouts}
          onMove={(next) => commitLayout(next, card.i)}
          preventCollision={current.grid.preventCollision}
          verticalCompact={current.grid.verticalCompact}
        />
      )}
    </>
  );
}
