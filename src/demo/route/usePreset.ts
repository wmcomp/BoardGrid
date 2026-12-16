import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  demoOptions,
  exampleParam,
  featuresParam,
  presets,
  returnPresetParam,
  virtualParam,
} from './constant';

export function usePreset() {
  // History entries can point to the same preset with different return URLs.
  const [href, setHref] = useState(() => window.location.href);
  const url = new URL(href);
  const example = url.searchParams.get(exampleParam);
  const page =
    example === featuresParam || example === virtualParam ? example : null;
  const param = page ? url.searchParams.get(returnPresetParam) : example;
  const preset = presets.find((item) => item.param === param) ?? presets[0];
  const value = page ?? preset.storageKey;
  const selectRef = useRef<HTMLSelectElement>(null);
  const previous = useRef(value);

  useLayoutEffect(() => {
    if (previous.current !== value) selectRef.current?.focus();
    previous.current = value;
  }, [value]);

  useEffect(() => {
    const sync = () => setHref(window.location.href);
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  function hrefFor(key: string) {
    const next = new URL(href);
    const params = next.searchParams;
    params.delete(returnPresetParam);
    if (key === featuresParam || key === virtualParam) {
      params.set(exampleParam, key);
      if (preset.param !== null) params.set(returnPresetParam, preset.param);
    } else {
      const dashboard = presets.find((item) => item.storageKey === key);
      if (dashboard?.param) params.set(exampleParam, dashboard.param);
      else params.delete(exampleParam);
    }
    return next.href;
  }

  function select(key: string) {
    if (key === value) return;
    const next = hrefFor(key);
    window.history.pushState(null, '', next);
    setHref(next);
  }

  return {
    config: { initial: preset.initial, presets, storageKey: preset.storageKey },
    hrefFor,
    navigation: {
      grouped: !page && preset.param !== null,
      onChange: select,
      options: demoOptions,
      selectRef,
      value,
    },
    onBack: () => select(preset.storageKey),
    page,
  };
}
