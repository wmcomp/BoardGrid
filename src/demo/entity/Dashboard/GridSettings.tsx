import { useState } from 'react';
import { GridOption, gridOptions } from '../../components/GridOption';
import { Icon } from '../../components/Icon';
import { sameDashboard } from '../../model/dashboard';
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
        <div className="grid-options">
          {gridOptions.map(({ key, label, description }) => (
            <GridOption
              checked={grid[key]}
              description={description}
              key={key}
              label={label}
              onChange={(value) => setGrid({ ...grid, [key]: value })}
            />
          ))}
        </div>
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
