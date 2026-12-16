import type { Ref } from 'react';

export type DemoNavigation = {
  grouped: boolean;
  onChange: (value: string) => void;
  options: readonly { label: string; value: string }[];
  selectRef: Ref<HTMLSelectElement>;
  value: string;
};
