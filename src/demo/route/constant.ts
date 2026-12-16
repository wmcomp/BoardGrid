import { example, groupedExample, storageKey } from '../model/dashboard';

export const exampleParam = 'example';

export const presets = [
  {
    initial: example,
    label: 'Стандартный',
    param: null,
    storageKey,
  },
  {
    initial: groupedExample,
    label: 'С группами',
    param: 'groups',
    storageKey: `${storageKey}.groups`,
  },
] as const;

export const featuresParam = 'features';
export const virtualParam = 'virtual';
export const returnPresetParam = 'returnPreset';

export const demoOptions = [
  ...presets.map(({ label, storageKey }) => ({ label, value: storageKey })),
  { label: 'Возможности сетки', value: featuresParam },
  { label: 'Виртуализация', value: virtualParam },
];
