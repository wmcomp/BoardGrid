import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';

addons.setConfig({
  selectedPanel: 'storybook/docs/panel',
  theme: create({
    base: 'light',
    brandTitle: 'BoardGrid',
    brandUrl: 'https://wmcomp.github.io/BoardGrid/',
    colorSecondary: '#3457ef',
  }),
});
