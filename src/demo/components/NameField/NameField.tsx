import { maxNameLength } from '../../model/dashboard';

export function NameField({ name }: { name: string }) {
  return (
    <label>
      Название
      <input
        defaultValue={name}
        maxLength={maxNameLength}
        name="name"
        pattern=".*\S.*"
        required
      />
    </label>
  );
}
