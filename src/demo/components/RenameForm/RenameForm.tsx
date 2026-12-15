import { Icon } from '../Icon';
import { NameField } from '../NameField';

export function RenameForm({
  name,
  onRename,
  onUnchanged,
}: {
  name: string;
  onRename: (name: string) => void;
  onUnchanged: () => void;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const value = String(
          new FormData(event.currentTarget).get('name'),
        ).trim();
        if (!value) return;
        if (value === name.trim()) onUnchanged();
        else onRename(value);
      }}
    >
      <NameField name={name} />
      <button className="btn primary" type="submit">
        <Icon name="check" />
        Сохранить
      </button>
    </form>
  );
}
