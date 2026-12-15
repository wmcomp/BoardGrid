import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { sameDashboard } from '../../model/dashboard';
import { gridOptions } from './constant';
import { useDashboard } from './context';
import { DeleteSavesDialog } from './DeleteSavesDialog';

export function GridSettings() {
  const { current, closeDialog, commit } = useDashboard();
  const [grid, setGrid] = useState(current.grid);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <form
        className="grid-settings"
        onSubmit={(event) => {
          event.preventDefault();
          const next = { ...current, grid };
          if (sameDashboard(current, next)) closeDialog();
          else commit(next);
        }}
      >
        {gridOptions.map(({ key, label, description }) => (
          <label className="grid-option" key={key}>
            <span>
              <strong>{label}</strong>
              <span id={key}>{description}</span>
            </span>
            <input
              aria-describedby={key}
              aria-label={label}
              checked={grid[key]}
              onChange={(event) =>
                setGrid({ ...grid, [key]: event.currentTarget.checked })
              }
              type="checkbox"
            />
          </label>
        ))}
        <div className="grid-actions">
          <button
            aria-haspopup="dialog"
            className="btn danger"
            onClick={() => setConfirming(true)}
            type="button"
          >
            <Icon name="trash" size={17} />
            Удалить сохранения
          </button>
          <button className="btn primary" type="submit">
            Применить
          </button>
        </div>
      </form>
      {confirming && <DeleteSavesDialog close={() => setConfirming(false)} />}
    </>
  );
}
