import { example, groupedExample, storageKey } from '../model/dashboard';

export const exampleParam = 'example';
export const groupsParam = 'groups';

export const routes = {
  dashboard: {
    alternate: {
      href: `?${exampleParam}=${groupsParam}`,
      icon: 'folder',
      label: 'Открыть пример с группами',
    },
    initial: example,
    storageKey,
  },
  groups: {
    alternate: {
      href: './',
      icon: 'board',
      label: 'Вернуться к дашборду',
    },
    initial: groupedExample,
    storageKey: `${storageKey}.groups`,
  },
} as const;
