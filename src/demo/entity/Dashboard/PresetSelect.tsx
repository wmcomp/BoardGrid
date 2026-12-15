import { Icon } from '../../components/Icon';
import { useDashboard } from './context';

export function PresetSelect() {
  const {
    config: { initial, presets, selectPreset, storageKey },
    presetSelect,
  } = useDashboard();
  const grouped = initial.items.some((item) => item.children);
  return (
    <label className="btn select-control preset">
      <Icon name={grouped ? 'folder' : 'board'} size={17} />
      <select
        aria-label="Пресет"
        onChange={(event) => selectPreset(event.currentTarget.value)}
        ref={presetSelect}
        value={storageKey}
      >
        {presets.map((preset) => (
          <option key={preset.storageKey} value={preset.storageKey}>
            {preset.label}
          </option>
        ))}
      </select>
      <Icon name="down" size={15} />
    </label>
  );
}
