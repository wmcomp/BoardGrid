import { Icon } from '../../components/Icon';
import { RenameForm } from '../../components/RenameForm';
import { example, sameDashboard } from '../../model/dashboard';
import { useDashboard } from './context';

export function DashboardSettings() {
  const { closeDialog, commit, current, setCollapsedGroups } = useDashboard();
  return (
    <>
      <RenameForm
        name={current.title}
        onRename={(title) => commit({ ...current, title })}
        onUnchanged={closeDialog}
      />
      <div className="settings">
        <button
          onClick={() => {
            setCollapsedGroups([]);
            if (sameDashboard(current, example)) closeDialog();
            else commit(example);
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
