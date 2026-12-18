import {
  BoardGrid,
  type BoardGridProps,
  useBoardGrid,
} from '@vauweb/board-grid';

export function BenchmarkHookBoard({
  cols,
  layouts,
  onResize,
  onResizeStop,
  ...props
}: BoardGridProps) {
  const { gridProps } = useBoardGrid({ cols, defaultLayouts: layouts });
  return (
    <BoardGrid
      {...props}
      {...gridProps}
      onResize={(event) => {
        gridProps.onResize?.(event);
        onResize?.(event);
      }}
      onResizeStop={(event) => {
        gridProps.onResizeStop?.(event);
        onResizeStop?.(event);
      }}
    />
  );
}
