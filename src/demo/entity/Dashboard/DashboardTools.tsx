import { useEffect, useRef } from 'react';
import { Icon } from '../../components/Icon';
import { useDashboard } from './context';

export function DashboardTools() {
  const {
    canUndo,
    canRedo,
    undo,
    redo,
    hasSave,
    needsReset,
    saveFailed,
    editing,
  } = useDashboard();
  const storageError = needsReset || saveFailed;
  const pressed = useRef<HTMLButtonElement | null>(null);

  function step(button: HTMLButtonElement, action: () => void) {
    if (button === document.activeElement) pressed.current = button;
    action();
  }

  useEffect(() => {
    const button = pressed.current;
    if (!button) return;
    pressed.current = null;
    // At either end of history the pressed button becomes disabled. Keep
    // the next action reachable even when the edit changed scroll modes.
    const target = button.disabled
      ? button.parentElement?.querySelector<HTMLButtonElement>('button:enabled')
      : button;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'center' });
  });

  return (
    <>
      {!storageError && (
        <output
          className="save-state"
          title="Настройки сохраняются в этом браузере"
        >
          <Icon name="saved" size={19} />
          <span>
            {hasSave ? 'Сохранено локально' : 'Автосохранение включено'}
          </span>
        </output>
      )}
      {editing && (
        <div className="history">
          <button
            aria-label="Отменить"
            className="icon-button"
            disabled={!canUndo}
            onClick={(event) => step(event.currentTarget, undo)}
            title="Отменить"
            type="button"
          >
            <Icon name="undo" />
          </button>
          <button
            aria-label="Повторить"
            className="icon-button"
            disabled={!canRedo}
            onClick={(event) => step(event.currentTarget, redo)}
            title="Повторить"
            type="button"
          >
            <Icon name="redo" />
          </button>
        </div>
      )}
    </>
  );
}
