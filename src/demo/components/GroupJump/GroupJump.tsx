import { useId, useState } from 'react';
import type { Card } from '../../model/dashboard';
import css from './style.module.css';

export function GroupJump({
  groups,
  onJump,
}: {
  groups: Card[];
  onJump: (group: Card) => void;
}) {
  const [value, setValue] = useState(() => String(Math.min(50, groups.length)));
  const index = Number(value);
  const group = groups[index - 1];
  // Named groups and deleted groups can shift the numbering of a batch.
  const numbered = groups.every((item, i) => item.title === `Группа ${i + 1}`);
  const title =
    group && group.title !== `Группа ${index}`
      ? String(group.title)
      : undefined;
  const hint = useId();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (group) onJump(group);
      }}
    >
      <label>
        Группа
        <input
          aria-describedby={title ? hint : undefined}
          aria-invalid={!group}
          max={groups.length}
          min={1}
          name="group"
          onChange={(event) => setValue(event.currentTarget.value)}
          required
          type="number"
          value={value}
        />
      </label>
      <button
        aria-describedby={title ? hint : undefined}
        aria-label="Перейти"
        className="btn primary"
        disabled={!group}
        title={title}
        type="submit"
      >
        <span className={numbered ? undefined : css.caption}>
          Перейти
          {title && <small id={hint}>{title}</small>}
        </span>
      </button>
    </form>
  );
}
