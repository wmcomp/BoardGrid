import type { DropContext } from '../../../components/BoardGrid';
import { newId, widget, widgetSize } from './cards';
import { compactCols, kinds } from './constant';
import type { Kind } from './types';

export function catalogType(kind: Kind) {
  return `application/x-board-grid-${kind}`;
}

export function catalogItem({ dataTransfer, source, cols }: DropContext) {
  const kind = kinds.find(
    (candidate) =>
      source?.getAttribute('data-catalog-kind') === candidate ||
      dataTransfer?.types.includes(catalogType(candidate)),
  );
  if (!kind) return false;
  return {
    ...widget(kind, newId()),
    ...widgetSize(kind, cols === compactCols),
  };
}
