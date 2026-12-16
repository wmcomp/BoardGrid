import {
  availableForGroup,
  type Card,
  positionHints,
} from '../../model/dashboard';
import { Icon } from '../Icon';
import { NameField } from '../NameField';

export function GroupForm({
  items,
  onCreate,
}: {
  items: Card[];
  onCreate: (title: string, selected: ReadonlySet<string>) => void;
}) {
  const available = availableForGroup(items);
  const hint = positionHints(available);
  const names = new Set(items.map((item) => item.title));
  let index = 1;
  while (names.has(`Группа ${index}`)) index++;
  return (
    <form
      className="create-group"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const title = String(form.get('name')).trim();
        if (!title) return;
        onCreate(title, new Set(form.getAll('cards').map(String)));
      }}
    >
      <NameField name={`Группа ${index}`} />
      {available.length > 0 && (
        <fieldset>
          <legend>Виджеты на дашборде</legend>
          <div className="group-picker">
            {available.map((item) => (
              <label key={item.i}>
                <input name="cards" type="checkbox" value={item.i} />
                {item.payload?.name}
                {hint(item)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <p>Можно создать пустую группу и перетащить в неё виджеты позже.</p>
      <button className="btn primary" type="submit">
        <Icon name="folderPlus" />
        Создать группу
      </button>
    </form>
  );
}
