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
export const returnPresetParam = 'returnPreset';
