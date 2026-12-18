import {
  BoardCard,
  BoardDragHandle,
  BoardGrid,
  GridBackground,
  type LayoutItem,
  ResponsiveBoardGrid,
  type ResponsiveLayouts,
} from '@vauweb/board-grid';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@vauweb/board-grid/style.css';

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
  if (scenario === 'editor') {
    return (
      <main style={{ width: 480 }}>
        <BoardGrid
          background={
            <GridBackground color="#56789a" size={3} variant="dots" />
          }
          cols={4}
          containerPadding={[25, 15]}
          dragCancel=".actions"
          dragHandle=".grip"
          dragThreshold={20}
          gap={[10, 5]}
          layouts={
            sourceChanges.at(-1) ?? [
              { i: 'clip', w: 2, aspectRatio: { pixels: 1 } },
            ]
          }
          onChange={(items) => setSourceChanges([items])}
          positionStrategy={params.has('transform') ? 'transform' : 'absolute'}
          renderItem={() => (
            <header
              className="grip"
              style={{
                margin: '32px 12px',
                touchAction: 'none',
                userSelect: 'none',
              }}
            >
              <span>Title</span> <span className="actions">Actions</span>
              <button onClick={() => setDisabled('clicked')} type="button">
                {disabled ?? 'Open'}
              </button>
            </header>
          )}
          rowHeight={50}
          rows={8}
          virtualize
        />
      </main>
    );
  }
  if (scenario === 'virtual') {
    const probe = params.get('probe');
    if (probe) {
      const count = probe === 'scroll' ? 3 : 200;
      const cards = Array.from({ length: count }, (_, i) => ({
        i: String(i),
        title: 'Report',
        y: 15 + i,
      }));
      const content = (
        <main>
          <button type="button">Before</button>
          <BoardGrid
            cols={1}
            layouts={cards}
            renderItem={
              probe === 'plain'
                ? undefined
                : ({ i }) => {
                    if (probe === 'radio')
                      return (
                        <input
                          aria-label={i}
                          checked={i === params.get('checked')}
                          name="option"
                          readOnly
                          type="radio"
                        />
                      );
                    if (probe === 'scroll')
                      return (
                        <div style={{ height: 40, overflow: 'auto' }}>
                          <div style={{ height: 90 }}>More rows</div>
                        </div>
                      );
                    if (probe === 'shadow' && (i === '0' || i === '199'))
                      return (
                        <div
                          ref={(node) => {
                            if (!node || node.shadowRoot) return;
                            const root = node.attachShadow({ mode: 'open' });
                            for (const title of [i, `${i}-more`]) {
                              const button = document.createElement('button');
                              button.textContent = title;
                              root.append(button);
                            }
                          }}
                        />
                      );
                    if ((probe === 'late' || probe === 'hint') && i === '130')
                      return <button type="button">Details</button>;
                    return <div>Text</div>;
                  }
            }
            rowHeight={100}
            rows={count + 30}
            virtualize={{
              isItemFocusable:
                probe === 'hint' ? ({ i }) => i === '130' : undefined,
              overscan: 0,
            }}
          />
          {probe === 'pair' && (
            <BoardGrid
              layouts={[{ i: 'next', y: 15 }]}
              onChange={() => {}}
              rowHeight={100}
              virtualize
            />
          )}
          <button type="button">After</button>
        </main>
      );
      return params.has('dialog') ? (
        <dialog style={{ width: 400 }}>{content}</dialog>
      ) : (
        content
      );
    }
    if (params.has('explicit')) {
      const cards = Array.from({ length: 25 }, (_, y) => ({
        ...card,
        i: String(y),
        y,
      }));
      return (
        <BoardGrid
          cols={1}
          layouts={cards}
          rowHeight={900}
          virtualize={{ overscan: 0 }}
        >
          <BoardCard layout={cards[0]}>
            <input
              aria-label="First"
              defaultChecked
              name="choice"
              type="radio"
            />
            <input aria-label="Second" name="choice" type="radio" />
          </BoardCard>
          {cards
            .slice(1)
            .reverse()
            .map((item) => (
              <BoardCard key={item.i} layout={item}>
                <button disabled={item.y > 2} type="button">
                  {item.i}
                </button>
              </BoardCard>
            ))}
        </BoardGrid>
      );
    }
    if (params.has('inputs') || params.has('sparse')) {
      const sparse = params.has('sparse');
      const items = Array.from({ length: sparse ? 2 : 1000 }, (_, y) => ({
        i: String(y),
        isResizable: false,
        y: sparse ? 15 + y * 10 : y,
      }));
      return (
        <main>
          <button type="button">Before</button>
          <BoardGrid
            cols={1}
            layouts={items}
            onChange={sparse ? () => {} : undefined}
            renderItem={({ i }) => {
              if (sparse) return null;
              if (params.has('svg') && i === '9')
                return (
                  <svg aria-label="Chart" height={50} width={100}>
                    <a href="#details">
                      <text y={20}>Details</text>
                    </a>
                  </svg>
                );
              return <input aria-label={i} />;
            }}
            rowHeight={100}
            rows={sparse ? 40 : undefined}
            virtualize={{
              isItemFocusable: params.has('skipWidgets')
                ? () => false
                : undefined,
              overscan: 0,
            }}
          />
          <button type="button">After</button>
        </main>
      );
    }
    if (params.has('nested'))
      return (
        <BoardGrid
          cols={3}
          layouts={[card, { ...group, children: [{ ...card, i: 'b' }], y: 1 }]}
          onChange={() => {}}
          rowHeight={100}
          rows={40}
          virtualize
        />
      );
    if (params.has('tab'))
      return (
        <main style={{ height: 100, overflowY: 'auto' }}>
          <BoardGrid
            cols={1}
            layouts={Array.from({ length: 100 }, (_, i) => ({
              i: String(i),
              isResizable: false,
              y: i,
            }))}
            onChange={() => {}}
            rowHeight={100}
            virtualize={{ overscan: 0 }}
          />
        </main>
      );
    // Leave the first column clear for moving and growing the editable card.
    const layouts = [
      card,
      ...Array.from({ length: 100 }, (_, y) => ({
        i: `row-${y}`,
        static: true,
        x: 1,
        y,
      })),
      {
        children: [
          { h: 1, i: 'first', w: 1, x: 0, y: 0 },
          { h: 1, i: 'last', w: 1, x: 0, y: 13 },
        ],
        h: 14,
        i: 'tall',
        x: 2,
        y: 14,
      },
    ];
    if (params.has('window'))
      return (
        <main style={{ overflowAnchor: 'none', width: 600 }}>
          <ResponsiveBoardGrid
            breakpoints={{ wide: 0 }}
            cols={{ wide: 6 }}
            layouts={{ wide: layouts }}
            virtualize={{ overscan: 0 }}
          />
        </main>
      );
    return (
      <main
        data-h={card.h}
        data-y={card.y}
        style={{ height: 270, overflowY: 'auto', width: 600 }}
      >
        <BoardGrid
          cols={3}
          gap={[10, 20]}
          layouts={layouts}
          onChange={([next]) => setCard(next)}
          rowHeight={80}
          virtualize={!params.has('off')}
        />
      </main>
    );
  }
  if (scenario === 'adaptive') {
    const content = (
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
    return params.has('dialog') ? <dialog>{content}</dialog> : content;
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
  if (scenario === 'responsive-transfer') {
    return (
      <main
        data-received={targetChanges.length}
        data-sent={sourceChanges.length}
        style={{ width: 400 }}
      >
        <BoardGrid
          cols={4}
          group="source"
          layouts={sourceChanges.at(-1) ?? [card]}
          onChange={(next) => setSourceChanges((all) => [...all, next])}
          rowHeight={100}
          transferGroup="pair"
        />
        <section>
          <ResponsiveBoardGrid
            breakpoints={{ narrow: 0, wide: 360 }}
            cols={{ narrow: 2, wide: 4 }}
            dropConfig={{ item: { i: 'external' } }}
            group="target"
            layouts={{ wide: targetChanges.at(-1) ?? [] }}
            onChange={(_layouts, _breakpoint, next) =>
              setTargetChanges((all) => [...all, next])
            }
            rowHeight={100}
            rows={2}
            transferGroup="pair"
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
    const pixels = params.has('pixels');
    const items = pixels
      ? [
          card,
          {
            i: 'clip',
            static: true,
            aspectRatio: { pixels: 1 },
            x: 1,
            y: 0,
            w: 1,
            h: 1,
          },
        ]
      : tall
        ? [card, spacer]
        : [card];
    return (
      <main
        data-h={card.h}
        data-y={card.y}
        style={{
          height: tall ? 270 : 140,
          overflowY: 'auto',
          scrollbarGutter: params.has('stable') ? 'stable' : 'auto',
          width: pixels ? 400 : 800,
        }}
      >
        {params.has('responsive') ? (
          <ResponsiveBoardGrid
            breakpoints={{ normal: 0 }}
            cols={{ normal: 4 }}
            layouts={{ normal: items }}
            onChange={(_, __, [next]) => setCard(next)}
            rowHeight={100}
          />
        ) : (
          <BoardGrid
            cols={4}
            layouts={items}
            onChange={([next]) => setCard(next)}
            rowHeight={100}
          />
        )}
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
