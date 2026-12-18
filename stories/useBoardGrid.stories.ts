import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { Toolbar } from './Toolbar';
import source from './Toolbar.tsx?raw';

export default {
  component: Toolbar,
  parameters: {
    docs: {
      description: {
        component:
          'Перемещайте и расширяйте отчёт кнопками или мышью. Хук хранит раскладку и передаёт её доске через `gridProps`. Команды `move` и `resize` принимают смещение в ячейках, а `setLayouts` заменяет раскладку целиком.',
      },
      source: { code: source },
    },
  },
  title: 'useBoardGrid',
} satisfies Meta<typeof Toolbar>;

export const Commands: StoryObj<typeof Toolbar> = {
  args: { showResizeHandles: true },
  name: 'Панель команд',
};
