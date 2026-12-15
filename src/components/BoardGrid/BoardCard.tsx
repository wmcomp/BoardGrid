import { type PropsWithChildren, useContext } from 'react';
import { BoardGrid } from './BoardGrid.js';
import { CardFrame } from './CardFrame.js';
import { BoardStyleless, GridCardContext, GridControls } from './context.js';
import type { BoardCardProps } from './props.js';
import css from './style.module.css';

export function BoardCard<T extends object = PropsWithChildren>({
  layout,
  children,
  gridOptions,
  onChangeLayout,
  styleless: requestedStyleless,
  verticalCompact,
  ...props
}: BoardCardProps<T>) {
  const context = useContext(GridCardContext);
  const inherited = useContext(BoardStyleless);
  const styleless = requestedStyleless ?? inherited;
  const managed =
    layout && typeof context === 'function'
      ? context(layout, { ...props, children })
      : null;
  const card = managed ?? (
    <GridControls.Provider value={null}>
      <CardFrame {...props} layout={layout}>
        {children === undefined && layout?.children ? (
          <BoardGrid
            {...gridOptions}
            className={css.groupGrid}
            cols={layout.w}
            group={layout.i}
            layouts={layout.children}
            onChange={
              context === null && onChangeLayout
                ? (items) => onChangeLayout({ ...layout, children: items })
                : undefined
            }
            rows={layout.h}
            styleless={styleless}
            verticalCompact={verticalCompact ?? gridOptions?.verticalCompact}
          />
        ) : (
          children
        )}
      </CardFrame>
    </GridControls.Provider>
  );
  return (
    <BoardStyleless.Provider value={styleless}>{card}</BoardStyleless.Provider>
  );
}
