import { Icon } from '../../components/Icon';
import { RenameForm } from '../../components/RenameForm';
import { sameDashboard } from '../../model/dashboard';
import { useDashboard } from './context';

export function DashboardSettings() {
  const {
    closeDialog,
    commit,
    current,
    config: { initial, alternate },
  } = useDashboard();
  return (
    <>
      <RenameForm
        name={current.title}
        onRename={(title) => commit({ ...current, title })}
        onUnchanged={closeDialog}
      />
      <div className="settings">
        <a href={alternate.href}>
          <Icon name={alternate.icon} />
          {alternate.label}
        </a>
        <button
          onClick={() => {
            if (sameDashboard(current, initial)) closeDialog();
            else commit(initial);
          }}
          type="button"
        >
          <Icon name="reset" />
          Восстановить пример
        </button>
        <button
          className="danger"
          onClick={() => {
            if (current.items.length) commit({ ...current, items: [] });
            else closeDialog();
          }}
          type="button"
        >
          <Icon name="trash" />
          Очистить дашборд
        </button>
      </div>
    </>
  );
}
