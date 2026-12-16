import { useId, useRef, useState } from 'react';
import { metricKinds } from '../../model/dashboard';
import { Icon } from '../Icon';
import { maxBatchGroups } from './constant';

export function BatchFields({
  disabled,
  onAdd,
}: {
  disabled: boolean;
  onAdd: (groups: number, size: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const [groups, setGroups] = useState('0');
  const [size, setSize] = useState(String(metricKinds.length));
  const quantity = Number(groups);
  const perGroup = Number(size);
  const validGroups =
    groups !== '' &&
    Number.isInteger(quantity) &&
    quantity >= 0 &&
    quantity <= maxBatchGroups;
  const validSize =
    Number.isInteger(perGroup) &&
    perGroup >= 1 &&
    perGroup <= metricKinds.length;
  const count = validGroups && validSize ? quantity * perGroup : 0;
  return (
    <form
      className="batch-fields"
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled || count <= 0) return;
        onAdd(quantity, perGroup);
        setGroups('0');
        input.current?.focus({ preventScroll: true });
        input.current?.scrollIntoView?.({ block: 'nearest' });
      }}
    >
      <label>
        Добавить групп
        <input
          aria-describedby={hint}
          aria-invalid={!validGroups}
          disabled={disabled}
          max={maxBatchGroups}
          min={0}
          name="groups"
          onChange={(event) => setGroups(event.target.value)}
          ref={input}
          required
          type="number"
          value={groups}
        />
      </label>
      <label>
        Виджетов в группе
        <input
          aria-describedby={hint}
          aria-invalid={!validSize}
          disabled={disabled || !validGroups || !quantity}
          max={metricKinds.length}
          min={1}
          name="size"
          onChange={(event) => setSize(event.target.value)}
          required
          type="number"
          value={size}
        />
      </label>
      <p id={hint}>
        {!validGroups || !validSize
          ? `Введите целые числа. Групп от 0 до ${maxBatchGroups}, виджетов от 1 до ${metricKinds.length}.`
          : count > 0
            ? `Всего новых виджетов — ${count.toLocaleString('ru-RU')}.`
            : 'Для проверки виртуализации добавьте 100 групп по 10 виджетов.'}
      </p>
      <button
        className="btn primary"
        disabled={disabled || count <= 0}
        type="submit"
      >
        <Icon name="plus" size={17} />
        Добавить группы
      </button>
    </form>
  );
}
