import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Editor } from './Editor';
import editorSource from './Editor.tsx?raw';
import { Finance } from './Finance';
import financeSource from './Finance.tsx?raw';
import { Toolbar } from './Toolbar';
import toolbarSource from './Toolbar.tsx?raw';

export default {
  component: Toolbar,
  parameters: {
    docs: {
      description: {
        component:
          'Перемещайте и расширяйте отчёт кнопками или мышью. Хук хранит раскладку и передаёт её доске через `gridProps`. Команды `move` и `resize` принимают смещение в ячейках, а `setLayouts` заменяет раскладку целиком.',
      },
    },
  },
  title: 'useBoardGrid',
} satisfies Meta<typeof Toolbar>;

export const Commands: StoryObj<typeof Toolbar> = {
  args: { showResizeHandles: true },
  name: 'Панель команд',
  parameters: { docs: { source: { code: toolbarSource } } },
};

export const EditLayout: StoryObj<typeof Editor> = {
  name: 'Добавление и удаление виджетов',
  parameters: {
    docs: {
      description: {
        story:
          'Добавьте «Заказы», переместите «Продажи» вправо и увеличьте высоту. При удалении через `setLayouts` остальные карточки сохраняют размеры и положение.',
      },
      source: { code: editorSource },
    },
  },
  render: Editor,
};

export const Transfer: StoryObj<typeof Finance> = {
  name: 'Перенос в группу и обратно',
  parameters: {
    docs: {
      description: {
        story:
          'Отправьте «Налоги» в группу «Финансы» кнопкой или перетащите их мышью. Метод `transfer` принимает путь к группе. Параметр `autoGrowGroups` разрешает группе расти при переносе.',
      },
      source: { code: financeSource },
    },
  },
  render: Finance,
};
