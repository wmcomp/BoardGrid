import { Icon } from '../../components/Icon';
import { periods } from '../../model/dashboard';
import { useDashboard } from './context';

export function DashboardToolbar() {
  const {
    current: { title, days },
    editing,
    setPeriod,
    openDialog,
  } = useDashboard();
  return (
    <div className="toolbar">
      <div className="heading">
        <h1>{title}</h1>
        {editing && (
          <button
            aria-label="Настройки дашборда"
            className="icon-button"
            onClick={() => openDialog('settings')}
            title="Настройки дашборда"
            type="button"
          >
            <Icon name="edit" size={17} />
          </button>
        )}
      </div>
      <div className="actions">
        <label className="btn select-control period">
          <Icon name="calendar" size={17} />
          <select
            aria-label="Период"
            onChange={(event) =>
              setPeriod(periods[event.currentTarget.selectedIndex])
            }
            value={days}
          >
            {periods.map((value) => (
              <option key={value} value={value}>
                Последние {value} дней
              </option>
            ))}
          </select>
          <Icon name="down" size={15} />
        </label>
        {editing && (
          <>
            <button
              aria-label="Создать группу"
              className="btn add-group"
              onClick={() => openDialog('group')}
              title="Создать группу"
              type="button"
            >
              <Icon name="folderPlus" size={18} />
              <span>Группа</span>
            </button>
            <button
              aria-label="Добавить виджет"
              className="btn primary"
              onClick={() => openDialog('catalog')}
              type="button"
            >
              <Icon name="plus" size={19} />
              <span>
                <span className="add-label">Добавить </span>виджет
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
