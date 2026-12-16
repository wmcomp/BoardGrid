import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { useDashboard } from './context';

export function ResetDashboardDialog({ close }: { close: () => void }) {
  const { resetDashboard } = useDashboard();
  const [failure, setFailure] = useState(false);
  return (
    <Dialog close={close} title="Сбросить дашборд?">
      <form
        className="reset-dashboard"
        onSubmit={(event) => {
          event.preventDefault();
          if (!resetDashboard()) setFailure(true);
        }}
      >
        <p>
          Дашборд вернётся к исходному виду. Из этого браузера будут удалены
          сохранённые раскладки, настройки и история изменений. Отменить это
          действие нельзя.
        </p>
        {failure && (
          <p role="alert">Не удалось сбросить дашборд. Попробуйте ещё раз.</p>
        )}
        <div className="grid-actions">
          <button className="btn" onClick={close} type="button">
            Отмена
          </button>
          <button className="btn confirm-reset" type="submit">
            Сбросить
          </button>
        </div>
      </form>
    </Dialog>
  );
}
