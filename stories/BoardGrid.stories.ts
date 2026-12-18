import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Groups } from './Groups';
import groupsSource from './Groups.tsx?raw';
import { LongBoard } from './LongBoard';
import longBoardSource from './LongBoard.tsx?raw';
import { Metrics } from './Metrics';
import metricsSource from './Metrics.tsx?raw';
import { VirtualList } from './VirtualList';
import virtualSource from './VirtualList.tsx?raw';

export default {
  component: Metrics,
  parameters: {
    docs: {
      description: {
        component:
          'Перетащите карточку за шесть точек или потяните за край, чтобы изменить размер. С клавиатуры выберите ручку клавишей Tab, нажмите Enter и используйте стрелки. Enter сохраняет правку, Escape отменяет её.\n\n' +
          '`createLayout` размещает карточки по две в ряд. После правки `onChange` передаёт обновлённый массив в состояние React. [Как подключить BoardGrid](https://github.com/wmcomp/BoardGrid#подключение-к-другому-проекту)',
      },
    },
  },
  title: 'BoardGrid',
} satisfies Meta<typeof Metrics>;

export const Basic: StoryObj<typeof Metrics> = {
  args: { gap: 12, readOnly: false, rowHeight: 108 },
  argTypes: {
    gap: { control: { max: 32, min: 0, type: 'range' } },
    readOnly: { control: 'boolean' },
    rowHeight: { control: { max: 200, min: 96, type: 'range' } },
  },
  name: 'Редактирование сетки',
  parameters: { docs: { source: { code: metricsSource } } },
};

export const Nested: StoryObj<typeof Groups> = {
  args: { collapsibleGroups: true },
  name: 'Вложенные группы',
  parameters: {
    docs: {
      description: {
        story:
          'Перенесите «Возвраты» в группу «Продажи» и сверните её стрелкой в заголовке. Вложенная сетка хранится в `children`. При переносе `autoPlaceOnDrop` помогает найти свободную ячейку.',
      },
      source: { code: groupsSource },
    },
  },
  render: Groups,
};

export const Virtualized: StoryObj<typeof VirtualList> = {
  args: { overscan: 2 },
  argTypes: { overscan: { control: { max: 10, min: 0, type: 'range' } } },
  name: 'Виртуализация строк',
  parameters: {
    docs: {
      description: {
        story:
          'Прокрутите список из 1 000 заказов. В DOM остаются видимые строки и небольшой запас сверху и снизу. Его размер задаёт `overscan`.',
      },
      source: { code: virtualSource },
    },
  },
  render: VirtualList,
};

export const EditableList: StoryObj<typeof LongBoard> = {
  name: 'Редактирование 1 000 отчётов',
  parameters: {
    docs: {
      description: {
        story:
          'Потяните за правый нижний угол первого отчёта. Прокрутите доску вниз и вернитесь к началу. Виртуализация убирает невидимые карточки из DOM, а новая геометрия остаётся в состоянии React.',
      },
      source: { code: longBoardSource },
    },
  },
  render: LongBoard,
};
