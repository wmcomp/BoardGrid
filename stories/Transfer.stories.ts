import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Catalog } from './Catalog';
import catalogSource from './Catalog.tsx?raw';
import { SavedBoard } from './SavedBoard';
import savedSource from './SavedBoard.tsx?raw';
import { TwoBoards } from './TwoBoards';
import boardsSource from './TwoBoards.tsx?raw';

export default {
  component: TwoBoards,
  id: 'transfer',
  parameters: {
    docs: {
      description: {
        component:
          'Перетащите «Заказы» за шесть точек из входящих в отчёты или воспользуйтесь кнопкой. Доски с одинаковым `transferGroup` принимают карточки друг друга. Переключатель `linked` разрывает и восстанавливает связь.',
      },
    },
  },
  title: 'Перенос и сохранение',
} satisfies Meta<typeof TwoBoards>;

export const BetweenBoards: StoryObj<typeof TwoBoards> = {
  args: { linked: true },
  name: 'Перенос между досками',
  parameters: { docs: { source: { code: boardsSource } } },
};

export const ExternalCatalog: StoryObj<typeof Catalog> = {
  args: { autoPlaceOnDrop: false },
  name: 'Внешний каталог',
  parameters: {
    docs: {
      description: {
        story:
          'Перетащите «Добавить продажи» на сетку мышью или пальцем. `dropConfig` задаёт карточку для вставки, а `onDrop` сообщает её координаты. Нажатие кнопки добавляет карточку через `setLayouts`.',
      },
      source: { code: catalogSource },
    },
  },
  render: Catalog,
};

export const Persistence: StoryObj<typeof SavedBoard> = {
  name: 'Сохранение раскладки',
  parameters: {
    docs: {
      description: {
        story:
          'Переместите карточку или измените её размер. `onChange` сохранит в памяти идентификаторы, позиции и размеры. Нажмите «Сбросить доску», затем «Восстановить». При перезагрузке страницы сохранение исчезнет.',
      },
      source: { code: savedSource },
    },
  },
  render: SavedBoard,
};
