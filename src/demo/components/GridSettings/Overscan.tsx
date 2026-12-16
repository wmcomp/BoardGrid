import { useState } from 'react';

export function Overscan({
  disabled,
  value,
  onChange,
}: {
  disabled: boolean;
  value: number;
  onChange: (value: number) => void;
}) {
  // Allow an empty or unfinished number while typing, without saving it.
  const [draft, setDraft] = useState<string>();
  return (
    <label className="overscan">
      Запас строк
      <input
        aria-invalid={draft !== undefined}
        disabled={disabled}
        max={Number.MAX_SAFE_INTEGER}
        min={0}
        onBlur={() => setDraft(undefined)}
        onChange={(event) => {
          const input = event.currentTarget;
          // Native step validation tolerates small fractions such as 1e-8.
          if (
            !input.validity.valid ||
            !Number.isSafeInteger(input.valueAsNumber)
          ) {
            setDraft(input.value);
            return;
          }
          setDraft(undefined);
          if (input.valueAsNumber !== value) onChange(input.valueAsNumber);
        }}
        required
        type="number"
        value={draft ?? value}
      />
    </label>
  );
}
