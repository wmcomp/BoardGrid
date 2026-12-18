"use strict";(globalThis.rspackChunk_vauweb_board_grid||=[]).push([["f"],{"./stories/BoardGrid.stories.ts"(e,r,o){o.r(r),o.d(r,{Basic:()=>l,EditableList:()=>u,Nested:()=>n,Virtualized:()=>c,__namedExportsOrder:()=>p,default:()=>d});var a=o("./node_modules/react/jsx-runtime.js"),t=o("./lib/index.js");function Groups({collapsibleGroups:e=!0}){let r=(0,t.y)({cols:6,defaultLayouts:[{children:(0,t.V)([{i:"Покупки",w:2}],{cols:4,rows:2}),h:2,i:"Продажи",title:"Продажи",w:4},{i:"Возвраты",w:2}]});return(0,a.jsx)(t.i,{...r.gridProps,autoPlaceOnDrop:!0,collapsibleGroups:e,gap:12,renderItem:({i:e})=>(0,a.jsx)("strong",{style:{background:"#e8eeff",borderRadius:8,color:"#2544ac",display:"grid",flex:1,overflow:"hidden",placeItems:"center"},children:e}),rowHeight:112})}o("./lib/style.css");var s=`import { BoardGrid, createLayout, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Groups({ collapsibleGroups = true }) {
  const grid = useBoardGrid({
    cols: 6,
    defaultLayouts: [
      {
        children: createLayout([{ i: 'Покупки', w: 2 }], { cols: 4, rows: 2 }),
        h: 2,
        i: 'Продажи',
        title: 'Продажи',
        w: 4,
      },
      { i: 'Возвраты', w: 2 },
    ],
  });

  return (
    <BoardGrid
      {...grid.gridProps}
      autoPlaceOnDrop
      collapsibleGroups={collapsibleGroups}
      gap={12}
      renderItem={({ i }) => (
        <strong
          style={{
            background: '#e8eeff',
            borderRadius: 8,
            color: '#2544ac',
            display: 'grid',
            flex: 1,
            overflow: 'hidden',
            placeItems: 'center',
          }}
        >
          {i}
        </strong>
      )}
      rowHeight={112}
    />
  );
}
`,i=o("./node_modules/react/index.js"),d={component:function Metrics({gap:e=12,readOnly:r=!1,rowHeight:o=108}){let[s,d]=(0,i.useState)(()=>(0,t.V)([{i:"orders",payload:{color:"#e8eeff",name:"Заказы",value:"1 482"}},{i:"delivered",payload:{color:"#dcf7ee",name:"Доставлено",value:"1 320"}},{i:"shipping",payload:{color:"#fff1d9",name:"В пути",value:"138"}},{i:"returns",payload:{color:"#fce6ee",name:"Возвраты",value:"24"}}],{cols:4,itemsPerRow:2}));return(0,a.jsx)(t.i,{cols:4,gap:e,getItemLabel:({i:e,payload:r})=>r?.name??e,layouts:s,onChange:d,readOnly:r,renderItem:({i:e,payload:r})=>(0,a.jsxs)("article",{style:{background:r?.color,borderRadius:12,color:"#17233d",flex:1,overflow:"hidden",padding:16},children:[r?.name??e,(0,a.jsx)("strong",{style:{display:"block",fontSize:28,marginTop:8},children:r?.value})]}),rowHeight:o})},parameters:{docs:{description:{component:"Перетащите карточку за шесть точек или потяните за край, чтобы изменить размер. С клавиатуры выберите ручку клавишей Tab, нажмите Enter и используйте стрелки. Enter сохраняет правку, Escape отменяет её.\n\n`createLayout` размещает карточки по две в ряд. После правки `onChange` передаёт обновлённый массив в состояние React. [Как подключить BoardGrid](https://github.com/wmcomp/BoardGrid#подключение-к-другому-проекту)"}}},title:"BoardGrid"};let l={args:{gap:12,readOnly:!1,rowHeight:108},argTypes:{gap:{control:{max:32,min:0,type:"range"}},readOnly:{control:"boolean"},rowHeight:{control:{max:200,min:96,type:"range"}}},name:"Редактирование сетки",parameters:{docs:{source:{code:`import {
  BoardGrid,
  type BoardGridProps,
  createLayout,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Metrics({
  gap = 12,
  readOnly = false,
  rowHeight = 108,
}: Pick<BoardGridProps, 'gap' | 'readOnly' | 'rowHeight'>) {
  const [items, setItems] = useState(() =>
    createLayout<{ name: string; value: string; color: string }>(
      [
        {
          i: 'orders',
          payload: { color: '#e8eeff', name: 'Заказы', value: '1 482' },
        },
        {
          i: 'delivered',
          payload: { color: '#dcf7ee', name: 'Доставлено', value: '1 320' },
        },
        {
          i: 'shipping',
          payload: { color: '#fff1d9', name: 'В пути', value: '138' },
        },
        {
          i: 'returns',
          payload: { color: '#fce6ee', name: 'Возвраты', value: '24' },
        },
      ],
      { cols: 4, itemsPerRow: 2 },
    ),
  );

  return (
    <BoardGrid
      cols={4}
      gap={gap}
      getItemLabel={({ i, payload }) => payload?.name ?? i}
      layouts={items}
      onChange={setItems}
      readOnly={readOnly}
      renderItem={({ i, payload }) => (
        <article
          style={{
            background: payload?.color,
            borderRadius: 12,
            color: '#17233d',
            flex: 1,
            overflow: 'hidden',
            padding: 16,
          }}
        >
          {payload?.name ?? i}
          <strong style={{ display: 'block', fontSize: 28, marginTop: 8 }}>
            {payload?.value}
          </strong>
        </article>
      )}
      rowHeight={rowHeight}
    />
  );
}
`}}}},n={args:{collapsibleGroups:!0},name:"Вложенные группы",parameters:{docs:{description:{story:"Перенесите «Возвраты» в группу «Продажи» и сверните её стрелкой в заголовке. Вложенная сетка хранится в `children`. При переносе `autoPlaceOnDrop` помогает найти свободную ячейку."},source:{code:s}}},render:Groups},c={args:{overscan:2},argTypes:{overscan:{control:{max:10,min:0,type:"range"}}},name:"Виртуализация строк",parameters:{docs:{description:{story:"Прокрутите список из 1 000 заказов. В DOM остаются видимые строки и небольшой запас сверху и снизу. Его размер задаёт `overscan`."},source:{code:`import { BoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useMemo } from 'react';

export function VirtualList({ overscan = 2 }) {
  const orders = useMemo(
    () => Array.from({ length: 1000 }, (_, n) => ({ i: \`Заказ № $\{n + 1}\` })),
    [],
  );

  return (
    <section
      aria-label="Заказы"
      style={{ height: 280, overflow: 'auto' }}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Для прокрутки с клавиатуры.
      tabIndex={0}
    >
      <BoardGrid
        cols={2}
        gap={8}
        layouts={orders}
        renderItem={({ i }) => (
          <div
            style={{
              background: '#f0f4fb',
              borderRadius: 8,
              color: '#17233d',
              flex: 1,
              padding: 16,
            }}
          >
            {i}
          </div>
        )}
        rowHeight={56}
        virtualize={{ isItemFocusable: () => false, overscan }}
      />
    </section>
  );
}
`}}},render:function VirtualList({overscan:e=2}){let r=(0,i.useMemo)(()=>Array.from({length:1e3},(e,r)=>({i:`Заказ № ${r+1}`})),[]);return(0,a.jsx)("section",{"aria-label":"Заказы",style:{height:280,overflow:"auto"},tabIndex:0,children:(0,a.jsx)(t.i,{cols:2,gap:8,layouts:r,renderItem:({i:e})=>(0,a.jsx)("div",{style:{background:"#f0f4fb",borderRadius:8,color:"#17233d",flex:1,padding:16},children:e}),rowHeight:56,virtualize:{isItemFocusable:()=>!1,overscan:e}})})}},u={name:"Редактирование 1 000 отчётов",parameters:{docs:{description:{story:"Потяните за правый нижний угол первого отчёта. Прокрутите доску вниз и вернитесь к началу. Виртуализация убирает невидимые карточки из DOM, а новая геометрия остаётся в состоянии React."},source:{code:`import { BoardGrid, type LayoutInput } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function LongBoard() {
  const [layouts, setLayouts] = useState<LayoutInput[]>(() =>
    Array.from({ length: 1000 }, (_, i) => ({
      i: String(i),
      resizeHandles: ['se'],
      title: \`Отчёт $\{i + 1}\`,
    })),
  );

  return (
    <section aria-label="Отчёты" style={{ height: 500, overflowY: 'auto' }}>
      <BoardGrid
        cols={4}
        gap={8}
        getItemLabel={({ title }) => String(title)}
        layouts={layouts}
        onChange={setLayouts}
        positionStrategy={() => ({
          background: '#e8eeff',
          borderRadius: 10,
          color: '#17233d',
        })}
        rowHeight={96}
        virtualize
      />
    </section>
  );
}
`}}},render:function LongBoard(){let[e,r]=(0,i.useState)(()=>Array.from({length:1e3},(e,r)=>({i:String(r),resizeHandles:["se"],title:`Отчёт ${r+1}`})));return(0,a.jsx)("section",{"aria-label":"Отчёты",style:{height:500,overflowY:"auto"},children:(0,a.jsx)(t.i,{cols:4,gap:8,getItemLabel:({title:e})=>String(e),layouts:e,onChange:r,positionStrategy:()=>({background:"#e8eeff",borderRadius:10,color:"#17233d"}),rowHeight:96,virtualize:!0})})}},p=["Basic","Nested","Virtualized","EditableList"];l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: { gap: 12, readOnly: false, rowHeight: 108 },
  argTypes: {
    gap: { control: { max: 32, min: 0, type: 'range' } },
    readOnly: { control: 'boolean' },
    rowHeight: { control: { max: 200, min: 96, type: 'range' } },
  },
  name: 'Редактирование сетки',
  parameters: { docs: { source: { code: metricsSource } } },
}`,...l.parameters?.docs?.source}}},n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  args: { collapsibleGroups: true },
  name: 'Вложенные группы',
  parameters: {
    docs: {
      description: {
        story:
          'Перенесите \xabВозвраты\xbb в группу \xabПродажи\xbb и сверните её стрелкой в заголовке. Вложенная сетка хранится в \`children\`. При переносе \`autoPlaceOnDrop\` помогает найти свободную ячейку.',
      },
      source: { code: groupsSource },
    },
  },
  render: Groups,
}`,...n.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: { overscan: 2 },
  argTypes: { overscan: { control: { max: 10, min: 0, type: 'range' } } },
  name: 'Виртуализация строк',
  parameters: {
    docs: {
      description: {
        story:
          'Прокрутите список из 1 000 заказов. В DOM остаются видимые строки и небольшой запас сверху и снизу. Его размер задаёт \`overscan\`.',
      },
      source: { code: virtualSource },
    },
  },
  render: VirtualList,
}`,...c.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  name: 'Редактирование 1 000 отчётов',
  parameters: {
    docs: {
      description: {
        story:
          'Потяните за правый нижний угол первого отчёта. Прокрутите доску вниз и вернитесь к началу. Виртуализация убирает невидимые карточки из DOM, а новая геометрия остаётся в состоянии React.',
      },
      source: { code: longBoardSource },
    },
  },
  render: LongBoard,
}`,...u.parameters?.docs?.source}}}}}]);