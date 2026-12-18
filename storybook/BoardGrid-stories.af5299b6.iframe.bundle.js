"use strict";(globalThis.rspackChunkboard_grid||=[]).push([["f"],{"./stories/BoardGrid.stories.ts"(e,r,o){o.r(r),o.d(r,{Basic:()=>l,Nested:()=>c,Virtualized:()=>n,__namedExportsOrder:()=>p,default:()=>d});var a=o("./node_modules/react/jsx-runtime.js"),s=o("./lib/index.js");function Groups({collapsibleGroups:e=!0}){let r=(0,s.y)({cols:6,defaultLayouts:[{children:(0,s.V)([{i:"Покупки",w:2}],{cols:4,rows:2}),h:2,i:"Продажи",title:"Продажи",w:4},{i:"Возвраты",w:2}]});return(0,a.jsx)(s.i,{...r.gridProps,autoPlaceOnDrop:!0,collapsibleGroups:e,gap:12,renderItem:({i:e})=>(0,a.jsx)("strong",{style:{background:"#e8eeff",borderRadius:8,color:"#2544ac",display:"grid",flex:1,overflow:"hidden",placeItems:"center"},children:e}),rowHeight:112})}o("./lib/style.css");var t=`import { BoardGrid, createLayout, useBoardGrid } from 'board-grid';
import 'board-grid/style.css';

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
`,i=o("./node_modules/react/index.js"),d={component:function Metrics({gap:e=12,readOnly:r=!1,rowHeight:o=108}){let[t,d]=(0,i.useState)(()=>(0,s.V)([{i:"Заказы",payload:{color:"#e8eeff",value:"1 482"}},{i:"Доставлено",payload:{color:"#dcf7ee",value:"1 320"}},{i:"В пути",payload:{color:"#fff1d9",value:"138"}},{i:"Возвраты",payload:{color:"#fce6ee",value:"24"}}],{cols:4,itemsPerRow:2}));return(0,a.jsx)(s.i,{cols:4,gap:e,layouts:t,onChange:d,readOnly:r,renderItem:({i:e,payload:r})=>(0,a.jsxs)("article",{style:{background:r?.color,borderRadius:12,color:"#17233d",flex:1,overflow:"hidden",padding:16},children:[e,(0,a.jsx)("strong",{style:{display:"block",fontSize:28,marginTop:8},children:r?.value})]}),rowHeight:o})},parameters:{docs:{description:{component:"Перетащите карточку за шесть точек или потяните за край, чтобы изменить размер. С клавиатуры выберите ручку клавишей Tab, нажмите Enter и используйте стрелки. Enter сохраняет правку, Escape отменяет её.\n\n`createLayout` размещает карточки по две в ряд. После правки `onChange` передаёт обновлённый массив в состояние React. [Как подключить BoardGrid](https://github.com/wmcomp/BoardGrid#подключение-к-другому-проекту)"}}},title:"BoardGrid"};let l={args:{gap:12,readOnly:!1,rowHeight:108},argTypes:{gap:{control:{max:32,min:0,type:"range"}},readOnly:{control:"boolean"},rowHeight:{control:{max:200,min:96,type:"range"}}},name:"Редактирование сетки",parameters:{docs:{source:{code:`import { BoardGrid, type BoardGridProps, createLayout } from 'board-grid';
import 'board-grid/style.css';
import { useState } from 'react';

export function Metrics({
  gap = 12,
  readOnly = false,
  rowHeight = 108,
}: Pick<BoardGridProps, 'gap' | 'readOnly' | 'rowHeight'>) {
  const [items, setItems] = useState(() =>
    createLayout<{ value: string; color: string }>(
      [
        { i: 'Заказы', payload: { color: '#e8eeff', value: '1 482' } },
        { i: 'Доставлено', payload: { color: '#dcf7ee', value: '1 320' } },
        { i: 'В пути', payload: { color: '#fff1d9', value: '138' } },
        { i: 'Возвраты', payload: { color: '#fce6ee', value: '24' } },
      ],
      { cols: 4, itemsPerRow: 2 },
    ),
  );

  return (
    <BoardGrid
      cols={4}
      gap={gap}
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
          {i}
          <strong style={{ display: 'block', fontSize: 28, marginTop: 8 }}>
            {payload?.value}
          </strong>
        </article>
      )}
      rowHeight={rowHeight}
    />
  );
}
`}}}},c={args:{collapsibleGroups:!0},name:"Вложенные группы",parameters:{docs:{description:{story:"Перенесите «Возвраты» в группу «Продажи» и сверните её стрелкой в заголовке. Вложенная сетка хранится в `children`. При переносе `autoPlaceOnDrop` помогает найти свободную ячейку."},source:{code:t}}},render:Groups},n={args:{overscan:2},argTypes:{overscan:{control:{max:10,min:0,type:"range"}}},name:"Виртуализация строк",parameters:{docs:{description:{story:"Прокрутите список из 1 000 заказов. В DOM остаются видимые строки и небольшой запас сверху и снизу. Его размер задаёт `overscan`."},source:{code:`import { BoardGrid } from 'board-grid';
import 'board-grid/style.css';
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
`}}},render:function VirtualList({overscan:e=2}){let r=(0,i.useMemo)(()=>Array.from({length:1e3},(e,r)=>({i:`Заказ № ${r+1}`})),[]);return(0,a.jsx)("section",{"aria-label":"Заказы",style:{height:280,overflow:"auto"},tabIndex:0,children:(0,a.jsx)(s.i,{cols:2,gap:8,layouts:r,renderItem:({i:e})=>(0,a.jsx)("div",{style:{background:"#f0f4fb",borderRadius:8,color:"#17233d",flex:1,padding:16},children:e}),rowHeight:56,virtualize:{isItemFocusable:()=>!1,overscan:e}})})}},p=["Basic","Nested","Virtualized"];l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: { gap: 12, readOnly: false, rowHeight: 108 },
  argTypes: {
    gap: { control: { max: 32, min: 0, type: 'range' } },
    readOnly: { control: 'boolean' },
    rowHeight: { control: { max: 200, min: 96, type: 'range' } },
  },
  name: 'Редактирование сетки',
  parameters: { docs: { source: { code: metricsSource } } },
}`,...l.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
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
}`,...c.parameters?.docs?.source}}},n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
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
}`,...n.parameters?.docs?.source}}}}}]);