import type { Meta, StoryObj } from 'storybook-react-rsbuild';
import { CoreExample, examples } from './core';

export default {
  argTypes: { example: { table: { disable: true } } },
  component: CoreExample,
  parameters: {
    docs: {
      description: {
        component:
          'Функции `@vauweb/board-grid/core` работают без React и DOM. Меняйте входные данные ползунком и следите за результатом на схеме. В каждом примере можно скопировать отдельную функцию на TypeScript.',
      },
      source: { language: 'typescript' },
    },
  },
  title: 'Core',
} satisfies Meta<typeof CoreExample>;

function exampleProps(example: keyof typeof examples) {
  return {
    args: { example },
    parameters: { docs: { source: { code: examples[example].code } } },
  } satisfies StoryObj<typeof CoreExample>;
}

export const Resize = {
  ...exampleProps('resize'),
  name: 'Шаг и пропорции карточки',
};

export const Video = {
  ...exampleProps('video'),
  name: 'Видео 16∶9 и ограничения',
};

export const Wrap = {
  ...exampleProps('wrap'),
  name: 'Уплотнение по строкам',
};

export const Coordinates = {
  ...exampleProps('coordinates'),
  name: 'Свободное место и координаты',
};

export const Transfer = {
  ...exampleProps('transfer'),
  name: 'Перенос между группами',
};
