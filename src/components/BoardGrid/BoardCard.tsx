import { type PropsWithChildren, useContext } from 'react';
import { BoardGrid } from './BoardGrid.js';
import { CardFrame } from './CardFrame.js';
import { GridCardContext, GridControls } from './context.js';
import type { BoardCardProps } from './props.js';
import css from './style.module.css';

export function BoardCard<T extends object = PropsWithChildren>({
  layout,
  children,
  onChangeLayout,
  verticalCompact,
  ...props
}: BoardCardProps<T>) {
  const context = useContext(GridCardContext);
  if (layout && typeof context === 'function') {
    const managed = context(layout, { ...props, children });
    if (managed) return managed;
  }
  return (
    <GridControls.Provider value={null}>
      <CardFrame {...props} layout={layout}>
        {children === undefined && layout?.children ? (
          <BoardGrid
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
            verticalCompact={verticalCompact}
          />
        ) : (
          children
        )}
      </CardFrame>
    </GridControls.Provider>
  );
}
