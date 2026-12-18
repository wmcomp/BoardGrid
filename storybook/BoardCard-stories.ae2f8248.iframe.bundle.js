"use strict";(globalThis.rspackChunk_vauweb_board_grid||=[]).push([["p"],{"./stories/BoardCard.stories.ts"(e,r,a){a.r(r),a.d(r,{CustomHandle:()=>n,DragRegion:()=>l,Explicit:()=>i,Styleless:()=>c,__namedExportsOrder:()=>u,default:()=>d});var t=a("./node_modules/react/jsx-runtime.js"),o=a("./lib/index.js");a("./lib/style.css");var s=a("./node_modules/react/index.js"),d={component:function Report(){let[e,r]=(0,s.useState)("Мои заказы"),a={h:1,i:"orders",payload:{children:(0,t.jsx)("strong",{style:{fontSize:28},children:"1 482"})},title:"Заказы",w:4,x:0,y:0};return(0,t.jsxs)("div",{style:{maxWidth:420},children:[(0,t.jsxs)("label",{children:["Заголовок карточки",(0,t.jsx)("input",{onChange:e=>r(e.target.value),placeholder:"Заказы",style:{display:"block",marginBlock:12},value:e})]}),(0,t.jsx)(o.i,{cols:4,layouts:[a],readOnly:!0,renderItem:e=>(0,t.jsx)(o.j,{layout:e}),rowHeight:112,children:(0,t.jsx)(o.j,{layout:{...a,title:e||a.title},style:{background:"#e8eeff",borderRadius:12,padding:12}})})]})},parameters:{docs:{description:{component:"Измените локальный заголовок явной карточки или очистите поле, чтобы вернуть заголовок из `layouts`. В обоих случаях `renderItem` получает исходные данные доски, а число заказов берётся из `payload.children`."}}},title:"BoardCard"};let i={name:"Явная карточка и renderItem",parameters:{docs:{source:{code:`import { BoardCard, BoardGrid, type LayoutItem } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Report() {
  const [title, setTitle] = useState('Мои заказы');
  const item: LayoutItem = {
    h: 1,
    i: 'orders',
    payload: { children: <strong style={{ fontSize: 28 }}>1 482</strong> },
    title: 'Заказы',
    w: 4,
    x: 0,
    y: 0,
  };

  return (
    <div style={{ maxWidth: 420 }}>
      <label>
        Заголовок карточки
        <input
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Заказы"
          style={{ display: 'block', marginBlock: 12 }}
          value={title}
        />
      </label>
      <BoardGrid
        cols={4}
        layouts={[item]}
        readOnly
        renderItem={(current) => <BoardCard layout={current} />}
        rowHeight={112}
      >
        <BoardCard
          layout={{ ...item, title: title || item.title }}
          style={{ background: '#e8eeff', borderRadius: 12, padding: 12 }}
        />
      </BoardGrid>
    </div>
  );
}
`}}}},n={name:"Собственная ручка переноса",parameters:{docs:{description:{story:"Перетащите карточку за шесть точек слева от названия. При `customHandle` место кнопки определяет `BoardDragHandle` внутри заголовка."},source:{code:`import {
  BoardCard,
  BoardDragHandle,
  BoardGrid,
  createLayout,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Sales() {
  const [items, setItems] = useState(() =>
    createLayout([{ i: 'sales', payload: { children: 'Продажи' }, w: 3 }], {
      cols: 6,
    }),
  );

  return (
    <BoardGrid
      cols={6}
      customHandle
      layouts={items}
      onChange={setItems}
      renderItem={(item) => (
        <header
          style={{ alignItems: 'center', display: 'flex', gap: 8, padding: 18 }}
        >
          <BoardDragHandle aria-label="Переместить продажи" />
          <strong>{item.payload?.children}</strong>
        </header>
      )}
      rowHeight={100}
    >
      <BoardCard
        layout={items[0]}
        style={{ background: '#dcf7ee', borderRadius: 12 }}
      />
    </BoardGrid>
  );
}
`}}},render:function Sales(){let[e,r]=(0,s.useState)(()=>(0,o.V)([{i:"sales",payload:{children:"Продажи"},w:3}],{cols:6}));return(0,t.jsx)(o.i,{cols:6,customHandle:!0,layouts:e,onChange:r,renderItem:e=>(0,t.jsxs)("header",{style:{alignItems:"center",display:"flex",gap:8,padding:18},children:[(0,t.jsx)(o.R,{"aria-label":"Переместить продажи"}),(0,t.jsx)("strong",{children:e.payload?.children})]}),rowHeight:100,children:(0,t.jsx)(o.j,{layout:e[0],style:{background:"#dcf7ee",borderRadius:12}})})}},l={name:"Область переноса и фоновая сетка",parameters:{docs:{description:{story:"Захватите заголовок «График» и перенесите его на соседние ячейки. Поле периода исключено через `dragCancel`, поэтому в нём можно выделять текст."},source:{code:`import {
  BoardGrid,
  GridBackground,
  type LayoutInput,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function DragArea() {
  const [items, setItems] = useState<LayoutInput[]>([
    { h: 2, i: 'chart', w: 3 },
  ]);

  return (
    <BoardGrid
      background={<GridBackground color="#829aca66" size={1} variant="lines" />}
      cols={6}
      containerPadding={[20, 16]}
      dragCancel="button:not([data-board-drag]), input, .tools"
      dragHandle=".title, [data-board-drag]"
      dragThreshold={8}
      gap={[12, 8]}
      getItemLabel={() => 'График'}
      layouts={items}
      onChange={setItems}
      renderItem={() => (
        <header
          className="title"
          style={{
            background: '#e8eeff',
            borderRadius: 10,
            cursor: 'grab',
            flex: 1,
            padding: 20,
            touchAction: 'none',
          }}
        >
          <strong>График</strong>
          <input
            aria-label="Период"
            defaultValue="Декабрь"
            style={{ boxSizing: 'border-box', marginTop: 12, width: '100%' }}
          />
        </header>
      )}
      rowHeight={64}
      rows={3}
    />
  );
}
`}}},render:function DragArea(){let[e,r]=(0,s.useState)([{h:2,i:"chart",w:3}]);return(0,t.jsx)(o.i,{background:(0,t.jsx)(o.N,{color:"#829aca66",size:1,variant:"lines"}),cols:6,containerPadding:[20,16],dragCancel:"button:not([data-board-drag]), input, .tools",dragHandle:".title, [data-board-drag]",dragThreshold:8,gap:[12,8],getItemLabel:()=>"График",layouts:e,onChange:r,renderItem:()=>(0,t.jsxs)("header",{className:"title",style:{background:"#e8eeff",borderRadius:10,cursor:"grab",flex:1,padding:20,touchAction:"none"},children:[(0,t.jsx)("strong",{children:"График"}),(0,t.jsx)("input",{"aria-label":"Период",defaultValue:"Декабрь",style:{boxSizing:"border-box",marginTop:12,width:"100%"}})]}),rowHeight:64,rows:3})}},c={name:"Свои стили и позиционирование",parameters:{docs:{description:{story:"Потяните за стрелку в углу и переключите способ позиционирования. Параметр `styleless` отключает стандартную тему. В примере стили карточки и фокуса заданы через атрибуты `data-*`."},source:{code:`import { BoardGrid, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function PlainBoard() {
  const [transform, setTransform] = useState(false);
  const grid = useBoardGrid({
    cols: 6,
    defaultLayouts: [
      { h: 2, i: 'chart', resizeHandles: ['se'], title: 'Продажи', w: 3 },
    ],
  });

  return (
    <>
      <style>{\`
        .reports [data-board-card] { background: #183456; color: white; border-radius: 10px; }
        .reports [data-board-title] { padding: 8px 44px 8px 12px; }
        .reports [data-board-drag], .reports [data-resize] { color: inherit; }
        .reports [data-board-active], .reports button:focus-visible {
          outline: 2px solid #089571;
          outline-offset: 2px;
        }
        .reports [data-board-drop="blocked"] { outline: 2px dashed #b42736; }
        .reports [data-board-placeholder] { background: #08957133; }
      \`}</style>
      <label style={{ display: 'block', marginBottom: 16 }}>
        <input
          checked={transform}
          onChange={(event) => setTransform(event.target.checked)}
          type="checkbox"
        />{' '}
        Позиционирование через transform
      </label>
      <BoardGrid
        {...grid.gridProps}
        className="reports"
        positionStrategy={transform ? 'transform' : 'absolute'}
        renderItem={({ w, h }) => (
          <strong style={{ paddingLeft: 12 }}>
            {w} \xd7 {h}
          </strong>
        )}
        renderResizeHandle={() => <span aria-hidden="true">↘</span>}
        rowHeight={88}
        styleless
      />
    </>
  );
}
`}}},render:function PlainBoard(){let[e,r]=(0,s.useState)(!1),a=(0,o.y)({cols:6,defaultLayouts:[{h:2,i:"chart",resizeHandles:["se"],title:"Продажи",w:3}]});return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)("style",{children:`
        .reports [data-board-card] { background: #183456; color: white; border-radius: 10px; }
        .reports [data-board-title] { padding: 8px 44px 8px 12px; }
        .reports [data-board-drag], .reports [data-resize] { color: inherit; }
        .reports [data-board-active], .reports button:focus-visible {
          outline: 2px solid #089571;
          outline-offset: 2px;
        }
        .reports [data-board-drop="blocked"] { outline: 2px dashed #b42736; }
        .reports [data-board-placeholder] { background: #08957133; }
      `}),(0,t.jsxs)("label",{style:{display:"block",marginBottom:16},children:[(0,t.jsx)("input",{checked:e,onChange:e=>r(e.target.checked),type:"checkbox"})," ","Позиционирование через transform"]}),(0,t.jsx)(o.i,{...a.gridProps,className:"reports",positionStrategy:e?"transform":"absolute",renderItem:({w:e,h:r})=>(0,t.jsxs)("strong",{style:{paddingLeft:12},children:[e," × ",r]}),renderResizeHandle:()=>(0,t.jsx)("span",{"aria-hidden":"true",children:"↘"}),rowHeight:88,styleless:!0})]})}},u=["Explicit","CustomHandle","DragRegion","Styleless"];i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  name: 'Явная карточка и renderItem',
  parameters: { docs: { source: { code: reportSource } } },
}`,...i.parameters?.docs?.source}}},n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  name: 'Собственная ручка переноса',
  parameters: {
    docs: {
      description: {
        story:
          'Перетащите карточку за шесть точек слева от названия. При \`customHandle\` место кнопки определяет \`BoardDragHandle\` внутри заголовка.',
      },
      source: { code: salesSource },
    },
  },
  render: Sales,
}`,...n.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  name: 'Область переноса и фоновая сетка',
  parameters: {
    docs: {
      description: {
        story:
          'Захватите заголовок \xabГрафик\xbb и перенесите его на соседние ячейки. Поле периода исключено через \`dragCancel\`, поэтому в нём можно выделять текст.',
      },
      source: { code: dragAreaSource },
    },
  },
  render: DragArea,
}`,...l.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  name: 'Свои стили и позиционирование',
  parameters: {
    docs: {
      description: {
        story:
          'Потяните за стрелку в углу и переключите способ позиционирования. Параметр \`styleless\` отключает стандартную тему. В примере стили карточки и фокуса заданы через атрибуты \`data-*\`.',
      },
      source: { code: plainSource },
    },
  },
  render: PlainBoard,
}`,...c.parameters?.docs?.source}}}}}]);
//# sourceMappingURL=BoardCard-stories.ae2f8248.iframe.bundle.js.map