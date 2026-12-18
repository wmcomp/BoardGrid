import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { DragArea } from './DragArea';
import dragAreaSource from './DragArea.tsx?raw';
import { PlainBoard } from './PlainBoard';
import plainSource from './PlainBoard.tsx?raw';
import { Report } from './Report';
import reportSource from './Report.tsx?raw';
import { Sales } from './Sales';
import salesSource from './Sales.tsx?raw';

export default {
  component: Report,
  parameters: {
    docs: {
      description: {
        component:
          'Измените локальный заголовок явной карточки или очистите поле, чтобы вернуть заголовок из `layouts`. В обоих случаях `renderItem` получает исходные данные доски, а число заказов берётся из `payload.children`.',
      },
    },
  },
  title: 'BoardCard',
} satisfies Meta<typeof Report>;

export const Explicit: StoryObj<typeof Report> = {
  name: 'Явная карточка и renderItem',
  parameters: { docs: { source: { code: reportSource } } },
};

export const CustomHandle: StoryObj<typeof Sales> = {
  name: 'Собственная ручка переноса',
  parameters: {
    docs: {
      description: {
        story:
          'Перетащите карточку за шесть точек слева от названия. При `customHandle` место кнопки определяет `BoardDragHandle` внутри заголовка.',
      },
      source: { code: salesSource },
    },
  },
  render: Sales,
};

export const DragRegion: StoryObj<typeof DragArea> = {
  name: 'Область переноса и фоновая сетка',
  parameters: {
    docs: {
      description: {
        story:
          'Захватите заголовок «График» и перенесите его на соседние ячейки. Поле периода исключено через `dragCancel`, поэтому в нём можно выделять текст.',
      },
      source: { code: dragAreaSource },
    },
  },
  render: DragArea,
};

export const Styleless: StoryObj<typeof PlainBoard> = {
  name: 'Свои стили и позиционирование',
  parameters: {
    docs: {
      description: {
        story:
          'Потяните за стрелку в углу и переключите способ позиционирования. Параметр `styleless` отключает стандартную тему. В примере стили карточки и фокуса заданы через атрибуты `data-*`.',
      },
      source: { code: plainSource },
    },
  },
  render: PlainBoard,
};
