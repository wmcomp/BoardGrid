import { useRef } from 'react';
import { Icon } from '../../components/Icon';
import { useDashboard } from './context';
import { DashboardStorageNotice } from './DashboardStorageNotice';
import { PresetSelect } from './PresetSelect';

export function DashboardHeader() {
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
    <header className="topbar">
      <div className="shell">
        <div className="brand">
          <svg aria-hidden="true" height="30" viewBox="0 0 30 30" width="30">
            <rect fill="#3457ef" height="17" rx="3" width="13" x="0" y="0" />
            <rect fill="#8ba3ff" height="10" rx="3" width="13" x="16" y="0" />
            <rect fill="#8ba3ff" height="10" rx="3" width="13" x="0" y="20" />
            <rect fill="#3457ef" height="17" rx="3" width="13" x="16" y="13" />
          </svg>
          BoardGrid
        </div>
        <div className="grid-tools">
          <PresetSelect />
          {editing && (
            <button
              aria-haspopup="dialog"
              className="btn"
              onClick={() => openDialog('grid')}
              type="button"
            >
              <Icon name="sliders" />
              Настройки сетки
            </button>
          )}
        </div>
        <div className="tools">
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
        </div>
      </div>
      {storageError && (
        <DashboardStorageNotice fallbackFocus={() => modeButton.current} />
      )}
    </header>
  );
}
