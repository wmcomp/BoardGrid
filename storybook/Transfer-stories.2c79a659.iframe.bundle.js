"use strict";(globalThis.rspackChunk_vauweb_board_grid||=[]).push([["s"],{"./stories/Transfer.stories.ts"(e,r,t){t.r(r),t.d(r,{BetweenBoards:()=>i,ExternalCatalog:()=>d,Persistence:()=>l,__namedExportsOrder:()=>c,default:()=>n});var o=t("./node_modules/react/jsx-runtime.js"),a=t("./lib/index.js");t("./lib/style.css");var s=t("./node_modules/react/index.js"),n={component:function TwoBoards({linked:e=!0}){let[r,t]=(0,s.useState)(()=>({inbox:(0,a.V)([{i:"Заказы",w:2}],{cols:4}),reports:(0,a.V)([],{cols:4})}));return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsx)("button",{disabled:!e,onClick:()=>t(({inbox:e,reports:r})=>({inbox:r,reports:e})),type:"button",children:r.inbox.length?"Перенести в отчёты":"Вернуть во входящие"}),["inbox","reports"].map(s=>(0,o.jsxs)("section",{children:[(0,o.jsx)("h3",{children:"inbox"===s?"Входящие":"Отчёты"}),(0,o.jsx)(a.i,{background:(0,o.jsx)(a.N,{variant:"cells"}),cols:4,gap:8,group:s,layouts:r[s],onChange:e=>t(r=>({...r,[s]:e})),renderItem:({i:e})=>(0,o.jsx)("strong",{style:{background:"#dcf7ee",borderRadius:8,color:"#135c4c",display:"grid",flex:1,overflow:"hidden",placeItems:"center"},children:e}),rowHeight:84,rows:2,transferGroup:e?"shop":void 0})]},s))]})},id:"transfer",parameters:{docs:{description:{component:"Перетащите «Заказы» за шесть точек из входящих в отчёты или воспользуйтесь кнопкой. Доски с одинаковым `transferGroup` принимают карточки друг друга. Переключатель `linked` разрывает и восстанавливает связь."}}},title:"Перенос и сохранение"};let i={args:{linked:!0},name:"Перенос между досками",parameters:{docs:{source:{code:`import { BoardGrid, createLayout, GridBackground } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function TwoBoards({ linked = true }) {
  const [boards, setBoards] = useState(() => ({
    inbox: createLayout([{ i: 'Заказы', w: 2 }], { cols: 4 }),
    reports: createLayout([], { cols: 4 }),
  }));

  return (
    <>
      <button
        disabled={!linked}
        onClick={() =>
          setBoards(({ inbox, reports }) => ({
            inbox: reports,
            reports: inbox,
          }))
        }
        type="button"
      >
        {boards.inbox.length ? 'Перенести в отчёты' : 'Вернуть во входящие'}
      </button>
      {(['inbox', 'reports'] as const).map((group) => (
        <section key={group}>
          <h3>{group === 'inbox' ? 'Входящие' : 'Отчёты'}</h3>
          <BoardGrid
            background={<GridBackground variant="cells" />}
            cols={4}
            gap={8}
            group={group}
            layouts={boards[group]}
            onChange={(items) =>
              setBoards((prev) => ({ ...prev, [group]: items }))
            }
            renderItem={({ i }) => (
              <strong
                style={{
                  background: '#dcf7ee',
                  borderRadius: 8,
                  color: '#135c4c',
                  display: 'grid',
                  flex: 1,
                  overflow: 'hidden',
                  placeItems: 'center',
                }}
              >
                {i}
              </strong>
            )}
            rowHeight={84}
            rows={2}
            transferGroup={linked ? 'shop' : undefined}
          />
        </section>
      ))}
    </>
  );
}
`}}}},d={args:{autoPlaceOnDrop:!1},name:"Внешний каталог",parameters:{docs:{description:{story:"Перетащите «Добавить продажи» на сетку мышью или пальцем. `dropConfig` задаёт карточку для вставки, а `onDrop` сообщает её координаты. Нажатие кнопки добавляет карточку через `setLayouts`."},source:{code:`import { BoardGrid, GridBackground, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Catalog({ autoPlaceOnDrop = false }) {
  const grid = useBoardGrid({ cols: 6 });
  const [message, setMessage] = useState('');
  const type = 'application/x-report';
  const item = { i: \`Продажи № $\{grid.layouts.length + 1}\`, w: 2 };

  return (
    <>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}
      >
        <button
          data-sales=""
          draggable
          onClick={() => {
            grid.setLayouts([...grid.layouts, item]);
            setMessage(\`Кнопка добавила карточку \xab$\{item.i}\xbb.\`);
          }}
          onDragStart={(event) => event.dataTransfer.setData(type, 'sales')}
          style={{ touchAction: 'none' }}
          type="button"
        >
          Добавить продажи
        </button>
        <button
          disabled={!grid.layouts.length}
          onClick={() => {
            grid.setLayouts([]);
            setMessage('');
          }}
          type="button"
        >
          Очистить
        </button>
      </div>
      <BoardGrid
        {...grid.gridProps}
        autoPlaceOnDrop={autoPlaceOnDrop}
        background={<GridBackground variant="cells" />}
        dropConfig={{
          item: ({ dataTransfer, source }) =>
            source || dataTransfer?.types.includes(type) ? item : false,
          touchSource: '[data-sales]',
        }}
        gap={8}
        onDrop={({ item }) =>
          setMessage(
            \`\xab$\{item.i}\xbb — колонка $\{item.x + 1}, строка $\{item.y + 1}\`,
          )
        }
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
        rowHeight={96}
      />
      <output>{message || 'Перетащите кнопку на сетку или нажмите её.'}</output>
    </>
  );
}
`}}},render:function Catalog({autoPlaceOnDrop:e=!1}){let r=(0,a.y)({cols:6}),[t,n]=(0,s.useState)(""),i="application/x-report",d={i:`Продажи № ${r.layouts.length+1}`,w:2};return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsxs)("div",{style:{display:"flex",flexWrap:"wrap",gap:8,marginBottom:12},children:[(0,o.jsx)("button",{"data-sales":"",draggable:!0,onClick:()=>{r.setLayouts([...r.layouts,d]),n(`Кнопка добавила карточку \xab${d.i}\xbb.`)},onDragStart:e=>e.dataTransfer.setData(i,"sales"),style:{touchAction:"none"},type:"button",children:"Добавить продажи"}),(0,o.jsx)("button",{disabled:!r.layouts.length,onClick:()=>{r.setLayouts([]),n("")},type:"button",children:"Очистить"})]}),(0,o.jsx)(a.i,{...r.gridProps,autoPlaceOnDrop:e,background:(0,o.jsx)(a.N,{variant:"cells"}),dropConfig:{item:({dataTransfer:e,source:r})=>!!(r||e?.types.includes(i))&&d,touchSource:"[data-sales]"},gap:8,onDrop:({item:e})=>n(`\xab${e.i}\xbb — колонка ${e.x+1}, строка ${e.y+1}`),renderItem:({i:e})=>(0,o.jsx)("strong",{style:{background:"#e8eeff",borderRadius:8,color:"#2544ac",display:"grid",flex:1,overflow:"hidden",placeItems:"center"},children:e}),rowHeight:96}),(0,o.jsx)("output",{children:t||"Перетащите кнопку на сетку или нажмите её."})]})}},l={name:"Сохранение раскладки",parameters:{docs:{description:{story:"Переместите карточку или измените её размер. `onChange` сохранит в памяти идентификаторы, позиции и размеры. Нажмите «Сбросить доску», затем «Восстановить». При перезагрузке страницы сохранение исчезнет."},source:{code:`import { BoardGrid, createLayout, type LayoutItem } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function SavedBoard() {
  const initial = [
    { h: 2, i: 'orders', w: 6 },
    { h: 2, i: 'returns', w: 6 },
  ];
  const [items, setItems] = useState(() => createLayout(initial));
  const [saved, save] =
    useState<Pick<LayoutItem, 'i' | 'x' | 'y' | 'w' | 'h'>[]>();
  const label = (i: string) => (i === 'orders' ? 'Заказы' : 'Возвраты');

  return (
    <>
      <BoardGrid
        gap={12}
        getItemLabel={({ i }) => label(i)}
        layouts={items}
        onChange={(next) => {
          setItems(next);
          save(next.map(({ i, x, y, w, h }) => ({ h, i, w, x, y })));
        }}
        renderItem={({ i }) => (
          <strong
            style={{
              background: i === 'orders' ? '#e8eeff' : '#fff1d9',
              borderRadius: 8,
              color: '#17233d',
              display: 'grid',
              flex: 1,
              overflow: 'hidden',
              placeItems: 'center',
            }}
          >
            {label(i)}
          </strong>
        )}
        rowHeight={72}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        <button onClick={() => setItems(createLayout(initial))} type="button">
          Сбросить доску
        </button>
        <button
          disabled={!saved}
          onClick={() => saved && setItems(createLayout(saved))}
          type="button"
        >
          Восстановить
        </button>
        <button disabled={!saved} onClick={() => save(undefined)} type="button">
          Удалить сохранение
        </button>
      </div>
      <pre style={{ overflow: 'auto' }}>
        {saved
          ? JSON.stringify(saved, null, 2)
          : 'Измените раскладку, чтобы сохранить её.'}
      </pre>
    </>
  );
}
`}}},render:function SavedBoard(){let e=[{h:2,i:"orders",w:6},{h:2,i:"returns",w:6}],[r,t]=(0,s.useState)(()=>(0,a.V)(e)),[n,i]=(0,s.useState)(),label=e=>"orders"===e?"Заказы":"Возвраты";return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsx)(a.i,{gap:12,getItemLabel:({i:e})=>label(e),layouts:r,onChange:e=>{t(e),i(e.map(({i:e,x:r,y:t,w:o,h:a})=>({h:a,i:e,w:o,x:r,y:t})))},renderItem:({i:e})=>(0,o.jsx)("strong",{style:{background:"orders"===e?"#e8eeff":"#fff1d9",borderRadius:8,color:"#17233d",display:"grid",flex:1,overflow:"hidden",placeItems:"center"},children:label(e)}),rowHeight:72}),(0,o.jsxs)("div",{style:{display:"flex",flexWrap:"wrap",gap:8,marginTop:12},children:[(0,o.jsx)("button",{onClick:()=>t((0,a.V)(e)),type:"button",children:"Сбросить доску"}),(0,o.jsx)("button",{disabled:!n,onClick:()=>n&&t((0,a.V)(n)),type:"button",children:"Восстановить"}),(0,o.jsx)("button",{disabled:!n,onClick:()=>i(void 0),type:"button",children:"Удалить сохранение"})]}),(0,o.jsx)("pre",{style:{overflow:"auto"},children:n?JSON.stringify(n,null,2):"Измените раскладку, чтобы сохранить её."})]})}},c=["BetweenBoards","ExternalCatalog","Persistence"];i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  args: { linked: true },
  name: 'Перенос между досками',
  parameters: { docs: { source: { code: boardsSource } } },
}`,...i.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: { autoPlaceOnDrop: false },
  name: 'Внешний каталог',
  parameters: {
    docs: {
      description: {
        story:
          'Перетащите \xabДобавить продажи\xbb на сетку мышью или пальцем. \`dropConfig\` задаёт карточку для вставки, а \`onDrop\` сообщает её координаты. Нажатие кнопки добавляет карточку через \`setLayouts\`.',
      },
      source: { code: catalogSource },
    },
  },
  render: Catalog,
}`,...d.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  name: 'Сохранение раскладки',
  parameters: {
    docs: {
      description: {
        story:
          'Переместите карточку или измените её размер. \`onChange\` сохранит в памяти идентификаторы, позиции и размеры. Нажмите \xabСбросить доску\xbb, затем \xabВосстановить\xbb. При перезагрузке страницы сохранение исчезнет.',
      },
      source: { code: savedSource },
    },
  },
  render: SavedBoard,
}`,...l.parameters?.docs?.source}}}}}]);