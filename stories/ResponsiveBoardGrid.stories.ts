import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { MeasuredBoard } from './MeasuredBoard';
import measuredSource from './MeasuredBoard.tsx?raw';
import { Reports } from './Reports';
import reportsSource from './Reports.tsx?raw';

export default {
  component: Reports,
  parameters: {
    docs: {
      description: {
        component:
          'Уменьшите ширину контейнера ползунком. При ширине меньше 480 px доска построит одну колонку по данным широкой раскладки. Переставьте карточки и верните прежнюю ширину. Для каждого варианта `onChange` сохраняет отдельную раскладку.',
      },
    },
  },
  title: 'ResponsiveBoardGrid',
} satisfies Meta<typeof Reports>;

export const Breakpoints: StoryObj<typeof Reports> = {
  args: { readOnly: false },
  name: 'Ширина контейнера',
  parameters: { docs: { source: { code: reportsSource } } },
};

export const Measured: StoryObj<typeof MeasuredBoard> = {
  name: 'Измерение через useResponsiveLayout',
  parameters: {
    docs: {
      description: {
        story:
          'Измените ширину ползунком и проследите за числом колонок. Хук `useResponsiveLayout` измеряет контейнер через `containerRef` и передаёт активную раскладку в `BoardGrid`.',
      },
      source: { code: measuredSource },
    },
  },
  render: MeasuredBoard,
};
