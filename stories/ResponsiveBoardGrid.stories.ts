import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Reports } from './Reports';
import source from './Reports.tsx?raw';

export default {
  component: Reports,
  parameters: {
    docs: {
      description: {
        component:
          'Уменьшите ширину контейнера ползунком. При ширине меньше 480 px карточки выстроятся в одну колонку. Переставьте их и верните прежнюю ширину. Для каждого варианта `onChange` сохраняет отдельную раскладку.',
      },
      source: { code: source },
    },
  },
  title: 'ResponsiveBoardGrid',
} satisfies Meta<typeof Reports>;

export const Breakpoints: StoryObj<typeof Reports> = {
  args: { readOnly: false },
  name: 'Ширина контейнера',
};
