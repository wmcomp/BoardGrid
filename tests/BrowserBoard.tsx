import {
  BoardCard,
  BoardDragHandle,
  BoardGrid,
  type LayoutItem,
  ResponsiveBoardGrid,
  type ResponsiveLayouts,
} from 'board-grid';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'board-grid/style.css';

// Exercise the public package with live React events and no demo styles.
function BrowserBoard() {
  const params = new URLSearchParams(location.search);
  const scenario = params.get('case');
  const [cols, setCols] = useState(4);
  const [header, setHeader] = useState(100);
  const [disabled, setDisabled] = useState(params.get('disabled'));
  const [card, setCard] = useState<LayoutItem>(() =>
    scenario === 'custom'
      ? { h: 2, i: 'a', isResizable: !disabled, w: 2, x: 1, y: 1 }
      : { h: 1, i: 'a', w: 1, x: 0, y: 0 },
  );
  const size = scenario === 'single' ? 1 : scenario === 'gap' ? 3 : 2;
  const [group, setGroup] = useState<LayoutItem>(() => ({
    children: [card],
    h: size,
    i: 'g',
    w: size,
    x: 0,
    y: 0,
  }));
  const [sourceChanges, setSourceChanges] = useState<LayoutItem[][]>([]);
  const [targetChanges, setTargetChanges] = useState<LayoutItem[][]>([]);
  const [variants, setVariants] = useState<ResponsiveLayouts>({ wide: [card] });
  if (scenario === 'adaptive') {
    return (
      <main style={{ width: 640 }}>
        <ResponsiveBoardGrid
          breakpoints={{ narrow: 0, wide: 600 }}
          cols={{ narrow: 2, wide: 4 }}
          layouts={variants}
          onChange={setVariants}
          rowHeight={110}
        />
      </main>
    );
  }
  if (scenario === 'catalog') {
    return (
      <main
        data-received={sourceChanges.length}
        data-x={card.x}
        data-y={card.y}
      >
        <button
          data-catalog=""
          draggable
          onDragStart={(event) =>
            event.dataTransfer.setData('text/plain', 'orders')
          }
          style={{ touchAction: 'none' }}
          type="button"
        >
          Orders
        </button>
        <section
          style={{
            transform: 'scale(0.5)',
            transformOrigin: 'top left',
            width: 440,
          }}
        >
          <BoardGrid
            cols={4}
            dropConfig={{
              item: ({ event, source, dataTransfer }) => ({
                i: source
                  ? 'touch'
                  : event.type === 'drop'
                    ? dataTransfer?.getData('text/plain') || 'missing'
                    : 'preview',
              }),
              touchSource: '[data-catalog]',
            }}
            gap={[40, 20]}
            layouts={sourceChanges.at(-1) ?? [card]}
            onChange={(next) => {
              setCard(next[0]);
              setSourceChanges((all) => [...all, next]);
            }}
            rowHeight={80}
            rows={4}
            transformScale={0.5}
          />
        </section>
      </main>
    );
  }
  if (scenario === 'stack' || scenario === 'compact-drop') {
    const stack = scenario === 'stack';
    const initial = stack
      ? [card]
      : [card, { ...group, children: [], h: 1, y: 1 }];
    return (
      <main
        data-received={targetChanges.length}
        data-sent={sourceChanges.length}
        style={{ width: 400 }}
      >
        <BoardGrid
          autoPlaceOnDrop
          cols={4}
          group="source"
          layouts={sourceChanges.at(-1) ?? initial}
          onChange={(next) => setSourceChanges((all) => [...all, next])}
          rowHeight={100}
          transferGroup={stack ? 'pair' : undefined}
          verticalCompact={!stack}
        />
        {stack && (
          <BoardGrid
            canDrop={() => !params.has('blocked')}
            cols={4}
            group="target"
            layouts={targetChanges.at(-1)}
            onChange={(next) => setTargetChanges((all) => [...all, next])}
            rowHeight={100}
            transferGroup="pair"
          />
        )}
      </main>
    );
  }
  if (scenario === 'root-gap') {
    return (
      <main data-x={card.x} data-y={card.y} style={{ width: 320 }}>
        <BoardGrid
          gap={32}
          layouts={[card]}
          onChange={([next]) => setCard(next)}
          rowHeight={params.has('fixed') ? 60 : undefined}
        />
      </main>
    );
  }
  if (scenario === 'reflow' || scenario === 'wheel-drop') {
    const pair = scenario === 'wheel-drop';
    const source = sourceChanges[sourceChanges.length - 1] ?? [card];
    const target = targetChanges[targetChanges.length - 1] ?? [
      { ...card, i: 'fixed', static: true, y: 3 },
    ];
    return (
      <main
        data-received={targetChanges.length}
        data-sent={sourceChanges.length}
        style={
          pair
            ? { display: 'flex', gap: 20 }
            : {
                boxSizing: 'border-box',
                height: 160,
                overflow: 'auto',
                width: 400,
              }
        }
      >
        <section style={pair ? { width: 400 } : undefined}>
          <BoardGrid
            cols={4}
            layouts={source}
            onChange={(next) => setSourceChanges((all) => [...all, next])}
            rowHeight={100}
            rows={pair ? 8 : undefined}
            transferGroup="test"
          />
        </section>
        {pair && (
          <section style={{ height: 300, overflowY: 'auto', width: 400 }}>
            <BoardGrid
              cols={4}
              layouts={target}
              onChange={(next) => setTargetChanges((all) => [...all, next])}
              rowHeight={100}
              rows={8}
              transferGroup="test"
            />
          </section>
        )}
      </main>
    );
  }
  if (scenario === 'edge') {
    const side = Number(params.get('side'));
    const width = Number(params.get('width'));
    const tile = side === 1 ? card : { ...card, x: 1, y: 1 };
    const inner = { ...group, children: [tile], h: side, i: 'inner', w: side };
    const outer = { ...inner, children: [inner], i: 'outer' };
    return (
      <main data-h={card.h} style={{ width }}>
        <BoardGrid
          gap={16}
          layouts={[outer]}
          onChange={([next]) => {
            const child = next.children?.[0].children?.[0];
            if (child) setCard(child);
          }}
        />
      </main>
    );
  }
  if (scenario === 'custom') {
    const paddingLeft = Number(params.get('indent'));
    const width = params.has('narrow') ? 384 : paddingLeft === 24 ? 720 : 900;
    const headerStyle = params.has('padding')
      ? { padding: 18 }
      : paddingLeft
        ? { paddingLeft }
        : undefined;
    return (
      <main data-w={card.w} data-x={card.x} style={{ width }}>
        <BoardGrid
          customHandle
          layouts={[card]}
          onChange={([next]) => setCard(next)}
          renderItem={() =>
            disabled === 'fieldset' || params.has('fieldset') ? (
              <fieldset disabled={disabled === 'fieldset'}>
                <BoardDragHandle />
              </fieldset>
            ) : (
              <header style={headerStyle}>
                <BoardDragHandle disabled={disabled === 'button'} />
              </header>
            )
          }
        />
        {disabled && (
          <button onClick={() => setDisabled(null)} type="button">
            Enable
          </button>
        )}
      </main>
    );
  }
  if (scenario === 'styleless') {
    return (
      <main style={{ color: 'rgb(35, 45, 55)', width: 480 }}>
        <BoardGrid
          cols={2}
          gap={[10, 20]}
          layouts={[group]}
          onChange={([next]) => setGroup(next)}
          rowHeight={140}
          styleless
        />
      </main>
    );
  }
  if (scenario === 'scroll' || scenario === 'wheel') {
    const tall = scenario === 'wheel';
    const spacer = { i: 'spacer', static: true, x: 3, y: 7 };
    return (
      <main
        data-h={card.h}
        data-y={card.y}
        style={{
          height: tall ? 270 : 140,
          overflowY: 'auto',
          scrollbarGutter: params.has('stable') ? 'stable' : 'auto',
          width: 800,
        }}
      >
        <BoardGrid
          cols={4}
          layouts={tall ? [card, spacer] : [card]}
          onChange={([next]) => setCard(next)}
          rowHeight={100}
        />
      </main>
    );
  }
  if (scenario === 'gap' || scenario === 'header') {
    const small = scenario === 'gap';
    return (
      <main
        data-x={group.children?.[0].x}
        data-y={group.children?.[0].y}
        style={{ width: small ? 375 : 800 }}
      >
        <BoardGrid
          cols={small ? 12 : 4}
          gap={small ? 16 : 0}
          layouts={[group]}
          onChange={([next]) => setGroup(next)}
          renderGroupHeader={
            small
              ? undefined
              : () => (
                  <header style={{ flex: 'none', height: header }}>
                    Group
                  </header>
                )
          }
          rowHeight={small ? undefined : 150}
        />
        {!small && (
          <button onClick={() => setHeader(50)} type="button">
            Shrink
          </button>
        )}
      </main>
    );
  }
  if (scenario === 'headerless') {
    return (
      <main style={{ width: 320 }}>
        <BoardCard
          groupHeader={false}
          layout={group}
          onChangeLayout={setGroup}
        />
      </main>
    );
  }
  if (scenario === 'standalone' || scenario === 'single') {
    return (
      <BoardCard
        data-child-x={group.children?.[0].x}
        layout={group}
        onChangeLayout={setGroup}
      />
    );
  }
  if (scenario === 'nested') {
    return (
      <main style={{ width: 800 }}>
        <button onClick={() => setCols(2)} type="button">
          {cols}
        </button>
        <BoardGrid
          cols={cols}
          layouts={[group]}
          onChange={([next]) => setGroup(next)}
          verticalCompact
        />
      </main>
    );
  }
  return (
    <main style={{ width: 900 }}>
      <BoardGrid
        layouts={[{ i: 'a', resizeHandles: ['ne'], y: 1 }]}
        onChange={() => {
          throw new Error('Unexpected resize commit');
        }}
      />
    </main>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<BrowserBoard />);
