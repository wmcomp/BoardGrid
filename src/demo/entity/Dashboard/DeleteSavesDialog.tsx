import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { useDashboard } from './context';

export function DeleteSavesDialog({ close }: { close: () => void }) {
  const {
    config: { presets, storageKey },
    deleteSaves,
  } = useDashboard();
  const [all, setAll] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof deleteSaves>>();
  const preset = presets.find((item) => item.storageKey === storageKey);
  return (
    <Dialog close={close} title="Удалить сохранения?">
      <form
        className="delete-saves"
        onSubmit={(event) => {
          event.preventDefault();
          const result = deleteSaves(all);
          if (result !== 'success') setFailure(result);
        }}
      >
        <p>
          {all
            ? 'Все пресеты вернутся к исходному виду.'
            : `Пресет «${preset?.label}» вернётся к исходному виду.`}{' '}
          В этом браузере будут удалены раскладки, настройки, несохранённые
          черновики и история изменений. Отменить это действие нельзя.
        </p>
        <label>
          <input
            checked={all}
            onChange={(event) => setAll(event.currentTarget.checked)}
            type="checkbox"
          />
          Удалить сохранения всех пресетов
        </label>
        {failure && (
          <p role="alert">
            {failure === 'partial'
              ? `Удалена только часть сохранений. Пресет «${preset?.label}» остался без изменений.`
              : 'Не удалось удалить сохранения.'}{' '}
            Попробуйте ещё раз.
          </p>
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
