import {
  Controls,
  Description,
  Primary,
  Stories,
  Title,
} from '@storybook/addon-docs/blocks';

export function DocsPage() {
  return (
    <>
      <Title />
      <Description of="meta" />
      <Primary />
      <Controls />
      <Stories includePrimary={false} title="Другие примеры" />
    </>
  );
}
