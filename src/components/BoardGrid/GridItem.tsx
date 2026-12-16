import { type ReactElement, useMemo } from 'react';
import { type Controls, GridControls } from './context.js';
import type { LayoutItem } from './types.js';

/** Keep the widget cache scoped to the lifetime of this mounted card. */
export function GridItem<T extends object>({
  controls,
  item,
  renderCard,
}: {
  controls: Controls | null;
  item: LayoutItem<T>;
  renderCard: (item: LayoutItem<T>) => ReactElement;
}) {
  const frame = useMemo(() => renderCard(item), [item, renderCard]);
  return (
    <GridControls.Provider value={controls}>{frame}</GridControls.Provider>
  );
}
