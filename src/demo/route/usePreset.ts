import { useEffect, useState } from 'react';
import {
  exampleParam,
  featuresParam,
  presets,
  returnPresetParam,
} from './constant';

function currentPreset() {
  const params = new URLSearchParams(window.location.search);
  const example = params.get(exampleParam);
  const param =
    example === featuresParam ? params.get(returnPresetParam) : example;
  return presets.find((preset) => preset.param === param) ?? presets[0];
}

export function usePreset() {
  const [preset, setPreset] = useState(currentPreset);

  useEffect(() => {
    const sync = () => setPreset(currentPreset());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function selectPreset(key: string) {
    const next = presets.find((item) => item.storageKey === key);
    if (!next || next === preset) return;
    const url = new URL(window.location.href);
    if (next.param === null) url.searchParams.delete(exampleParam);
    else url.searchParams.set(exampleParam, next.param);
    window.history.pushState(null, '', url);
    setPreset(next);
  }

  return {
    initial: preset.initial,
    param: preset.param,
    presets,
    selectPreset,
    storageKey: preset.storageKey,
  };
}
