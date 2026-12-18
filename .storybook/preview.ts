import type { Preview } from 'storybook-react-rsbuild';
import { DocsPage } from './DocsPage';
import './preview.css';

export default {
  parameters: {
    docs: {
      canvas: { sourceState: 'shown' },
      page: DocsPage,
      source: { language: 'tsx', type: 'code' },
    },
  },
  tags: ['autodocs'],
} satisfies Preview;
