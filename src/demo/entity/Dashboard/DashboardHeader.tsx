import { useRef } from 'react';
import { DemoHeader, type DemoNavigation } from '../../components/DemoHeader';
import { Icon } from '../../components/Icon';
import { useDashboard } from './context';
import { DashboardStorageNotice } from './DashboardStorageNotice';

export function DashboardHeader({
  navigation,
}: {
  navigation: DemoNavigation;
}) {
  const {
    canUndo,
    canRedo,
    undo,
    redo,
    hasSave,
    needsReset,
    saveFailed,
    editing,
    openDialog,
    toggleEditing,
  } = useDashboard();
  const storageError = needsReset || saveFailed;
  const modeButton = useRef<HTMLButtonElement>(null);
  return (
    <DemoHeader
      navigation={navigation}
      notice={
        storageError && (
          <DashboardStorageNotice fallbackFocus={() => modeButton.current} />
        )
      }
      settings={
        editing && (
          <button
            aria-haspopup="dialog"
            className="btn"
            onClick={() => openDialog('grid')}
            type="button"
          >
            <Icon name="sliders" />
            Настройки сетки
          </button>
        )
      }
    >
      {!storageError && (
        <output
          className="save-state"
          title="Настройки сохраняются в этом браузере"
        >
          <Icon name="saved" size={19} />
          {hasSave ? 'Сохранено локально' : 'Автосохранение включено'}
        </output>
      )}
      {editing && (
        <div className="history">
          <button
            aria-label="Отменить"
            className="icon-button"
            disabled={!canUndo}
            onClick={undo}
            title="Отменить"
            type="button"
          >
            <Icon name="undo" />
          </button>
          <button
            aria-label="Повторить"
            className="icon-button"
            disabled={!canRedo}
            onClick={redo}
            title="Повторить"
            type="button"
          >
            <Icon name="redo" />
          </button>
        </div>
      )}
      <button
        className="btn"
        onClick={toggleEditing}
        ref={modeButton}
        type="button"
      >
        <Icon name={editing ? 'eye' : 'edit'} />
        {editing ? 'Просмотр' : 'Редактировать'}
      </button>
    </DemoHeader>
  );
}
