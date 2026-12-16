import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { GridOption, gridOptions } from '../../components/GridOption';
import { Icon } from '../../components/Icon';
import type { Settings } from '../../model/VirtualExample';
import css from './style.module.css';

export function VirtualSettings({
  settings,
  onApply,
}: {
  settings: Settings;
  onApply: (settings: Settings) => void;
}) {
  const [draft, setDraft] = useState<Settings>();
  const close = () => setDraft(undefined);
  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label="Настройки сетки"
        className="btn"
        onClick={() => setDraft(settings)}
        title="Настройки сетки"
        type="button"
      >
        <Icon name="sliders" />
        <span>Настройки сетки</span>
      </button>
      {draft && (
        <Dialog close={close} title="Настройки сетки">
          <form
            className="grid-settings"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const overscan = draft.virtualize
                ? Number(values.get('overscan'))
                : settings.overscan;
              onApply({ ...draft, overscan });
              close();
            }}
          >
            <div className="grid-options">
              <GridOption
                checked={draft.virtualize}
                description="Загружать только видимые и соседние группы. Выключите, чтобы сравнить с полной доской."
                label="Виртуализация"
                onChange={(virtualize) => setDraft({ ...draft, virtualize })}
              />
              <label className={css.overscan}>
                Запас строк
                <input
                  defaultValue={settings.overscan}
                  disabled={!draft.virtualize}
                  max={Number.MAX_SAFE_INTEGER}
                  min={0}
                  name="overscan"
                  required
                  type="number"
                />
              </label>
              <GridOption
                checked={draft.readOnly}
                description="Скрыть ручки и отключить редактирование доски."
                label="Только просмотр"
                onChange={(readOnly) => setDraft({ ...draft, readOnly })}
              />
              {gridOptions.map(
                ({ key, label, description }) =>
                  key !== 'virtualize' && (
                    <GridOption
                      checked={draft[key]}
                      description={
                        key === 'autoPlaceOnDrop'
                          ? 'Разрешить перенос между группами. Сетка найдёт место и при необходимости увеличит группу.'
                          : key === 'resizable'
                            ? 'Разрешить менять размер карточек и групп. При увеличении карточки группа добавит нужные строки.'
                            : description
                      }
                      disabled={draft.readOnly && key !== 'verticalCompact'}
                      key={key}
                      label={label}
                      onChange={(checked) =>
                        setDraft({ ...draft, [key]: checked })
                      }
                    />
                  ),
              )}
            </div>
            <div className="grid-actions">
              <button className="btn" onClick={close} type="button">
                Отмена
              </button>
              <button className="btn primary" type="submit">
                Применить
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
