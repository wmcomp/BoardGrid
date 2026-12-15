import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { useDashboard } from './context';
import { useStorageNotice } from './useStorageNotice';

export function DashboardStorageNotice({
  fallbackFocus,
}: {
  fallbackFocus: () => HTMLElement | null;
}) {
  const { needsReset, saveFailed, save } = useDashboard();
  const [confirming, setConfirming] = useState(false);
  const notice = useStorageNotice();

  function close() {
    setConfirming(false);
  }

  return (
    <>
      <div className="storage-notice" ref={notice}>
        <span role="alert">
          {saveFailed
            ? 'Не удалось сохранить дашборд.'
            : 'Не удалось восстановить дашборд.'}{' '}
          {needsReset &&
            'Автосохранение отключено. Исходные данные не изменены. '}
          Несохранённые правки останутся до закрытия или перезагрузки страницы.
        </span>
        {needsReset ? (
          <button
            className="btn"
            onClick={() => setConfirming(true)}
            type="button"
          >
            Сбросить данные
          </button>
        ) : (
          <button
            className="btn"
            onClick={(event) => {
              const focused = event.currentTarget === document.activeElement;
              if (save() && focused) fallbackFocus()?.focus();
            }}
            type="button"
          >
            Повторить сохранение
          </button>
        )}
      </div>
      {confirming && (
        <Dialog
          close={close}
          fallbackFocus={fallbackFocus}
          title="Сбросить сохранённые данные?"
        >
          <p>
            Сохранённые данные будут заменены текущим дашбордом. Отменить замену
            нельзя.
          </p>
          <div className="settings">
            <button onClick={close} type="button">
              Отмена
            </button>
            <button
              className="danger"
              onClick={() => {
                save();
                close();
              }}
              type="button"
            >
              Заменить текущим дашбордом
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
