import { BoardGrid, GridBackground } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';
import { examples } from './constant';

export function CoreExample({ example }: { example: keyof typeof examples }) {
  const { calculate, hint, initial, label, min, max, rows, step } =
    examples[example];
  const [value, setValue] = useState(initial);
  const { cols, items, result } = calculate(value);

  return (
    <>
      <p style={{ marginTop: 0 }}>{hint}</p>
      <label>
        {label} — <strong>{value}</strong>
        <input
          aria-label={label}
          max={max}
          min={min}
          onChange={(event) => setValue(event.target.valueAsNumber)}
          step={step}
          style={{ display: 'block', margin: '12px 0', width: '100%' }}
          type="range"
          value={value}
        />
      </label>
      <output style={{ display: 'block', marginBottom: 16 }}>{result}</output>
      <BoardGrid
        background={<GridBackground color="#eef2fa" variant="cells" />}
        cols={cols}
        gap={6}
        layouts={items}
        readOnly
        renderItem={({ i }) => (
          <strong
            style={{
              background:
                i === 'b' ? '#c4f2e3' : i === 'c' ? '#ffe7b8' : '#d4dfff',
              borderRadius: 8,
              display: 'grid',
              flex: 1,
              fontSize: 'clamp(11px, 3.5cqw, 15px)',
              overflow: 'hidden',
              placeItems: 'center',
            }}
          >
            {i === 'orders' ? 'Заказы' : i}
          </strong>
        )}
        rowHeight={36}
        rows={rows}
      />
    </>
  );
}
