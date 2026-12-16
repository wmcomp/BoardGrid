import { useId } from 'react';

export function GridOption({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const descriptionId = useId();
  return (
    <label className="grid-option">
      <span>
        <strong>{label}</strong>
        <span id={descriptionId}>{description}</span>
      </span>
      <input
        aria-describedby={descriptionId}
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
        type="checkbox"
      />
    </label>
  );
}
