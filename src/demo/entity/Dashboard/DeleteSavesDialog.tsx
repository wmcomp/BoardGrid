import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { useDashboard } from './context';

export function DeleteSavesDialog({ close }: { close: () => void }) {
  const {
    config: { presets, storageKey },
    deleteSaves,
  } = useDashboard();
  const [failed, setFailed] = useState(false);
  const preset = presets.find((item) => item.storageKey === storageKey);
  return (
    <Dialog close={close} title="Удалить сохранения?">
      <form
        className="delete-saves"
        onSubmit={(event) => {
          event.preventDefault();
          const all = new FormData(event.currentTarget).has('all');
          if (!deleteSaves(all)) setFailed(true);
        }}
      >
        <p>
          Пресет «{preset?.label}» вернётся к исходному виду. Его раскладки,
          настройки и история изменений в этом браузере будут удалены. Отменить
          это действие нельзя.
        </p>
        <label>
          <input name="all" type="checkbox" />
          Удалить сохранения всех пресетов
        </label>
        {failed && (
          <p role="alert">Не удалось удалить сохранения. Попробуйте ещё раз.</p>
        )}
        <div className="grid-actions">
          <button className="btn" onClick={close} type="button">
            Отмена
          </button>
          <button className="btn confirm-delete" type="submit">
            Удалить
          </button>
        </div>
      </form>
    </Dialog>
  );
}
