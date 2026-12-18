"use strict";(globalThis.rspackChunk_vauweb_board_grid||=[]).push([["z"],{"./stories/useBoardGrid.stories.ts"(r,e,t){t.r(e),t.d(e,{Commands:()=>i,EditLayout:()=>d,Transfer:()=>n,__namedExportsOrder:()=>l,default:()=>a});var o=t("./node_modules/react/jsx-runtime.js"),s=t("./lib/index.js");t("./lib/style.css");var a={component:function Toolbar({showResizeHandles:r=!0}){let e=[{i:"Отчёт",w:2}],t=(0,s.y)({cols:4,defaultLayouts:e,rows:2}),[a]=t.layouts;return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsxs)("div",{style:{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16},children:[(0,o.jsx)("button",{disabled:0===a.x,onClick:()=>t.move(a.i,-1,0),type:"button",children:"Влево"}),(0,o.jsx)("button",{disabled:a.x+a.w===4,onClick:()=>t.move(a.i,1,0),type:"button",children:"Вправо"}),(0,o.jsx)("button",{disabled:a.x+a.w===4,onClick:()=>t.resize(a.i,1,0),type:"button",children:"Расширить"}),(0,o.jsx)("button",{onClick:()=>t.setLayouts(e),type:"button",children:"Сбросить"})]}),(0,o.jsx)(s.i,{...t.gridProps,background:(0,o.jsx)(s.N,{variant:"cells"}),gap:10,rowHeight:96,showResizeHandles:r,children:(0,o.jsxs)(s.j,{layout:a,style:{background:"#dcf7ee",borderRadius:10,color:"#135c4c",justifyContent:"center",padding:16},children:[(0,o.jsx)("strong",{children:a.i}),a.w," × ",a.h]})})]})},parameters:{docs:{description:{component:"Перемещайте и расширяйте отчёт кнопками или мышью. Хук хранит раскладку и передаёт её доске через `gridProps`. Команды `move` и `resize` принимают смещение в ячейках, а `setLayouts` заменяет раскладку целиком."}}},title:"useBoardGrid"};let i={args:{showResizeHandles:!0},name:"Панель команд",parameters:{docs:{source:{code:`import {
  BoardCard,
  BoardGrid,
  GridBackground,
  useBoardGrid,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Toolbar({ showResizeHandles = true }) {
  const initial = [{ i: 'Отчёт', w: 2 }];
  const grid = useBoardGrid({ cols: 4, defaultLayouts: initial, rows: 2 });
  const [report] = grid.layouts;

  return (
    <>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}
      >
        <button
          disabled={report.x === 0}
          onClick={() => grid.move(report.i, -1, 0)}
          type="button"
        >
          Влево
        </button>
        <button
          disabled={report.x + report.w === 4}
          onClick={() => grid.move(report.i, 1, 0)}
          type="button"
        >
          Вправо
        </button>
        <button
          disabled={report.x + report.w === 4}
          onClick={() => grid.resize(report.i, 1, 0)}
          type="button"
        >
          Расширить
        </button>
        <button onClick={() => grid.setLayouts(initial)} type="button">
          Сбросить
        </button>
      </div>
      <BoardGrid
        {...grid.gridProps}
        background={<GridBackground variant="cells" />}
        gap={10}
        rowHeight={96}
        showResizeHandles={showResizeHandles}
      >
        <BoardCard
          layout={report}
          style={{
            background: '#dcf7ee',
            borderRadius: 10,
            color: '#135c4c',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <strong>{report.i}</strong>
          {report.w} \xd7 {report.h}
        </BoardCard>
      </BoardGrid>
    </>
  );
}
`}}}},d={name:"Добавление и удаление виджетов",parameters:{docs:{description:{story:"Добавьте «Заказы», переместите «Продажи» вправо и увеличьте высоту. При удалении через `setLayouts` остальные карточки сохраняют размеры и положение."},source:{code:`import { BoardGrid, GridBackground, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Editor() {
  const grid = useBoardGrid({
    cols: 6,
    defaultLayouts: [{ h: 2, i: 'sales', title: 'Продажи', w: 3 }],
  });
  const hasOrders = grid.layouts.some(({ i }) => i === 'orders');

  return (
    <>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}
      >
        <button onClick={() => grid.move('sales', 1, 0)} type="button">
          Продажи вправо
        </button>
        <button onClick={() => grid.resize('sales', 0, 1, 's')} type="button">
          Увеличить высоту
        </button>
        <button
          onClick={() =>
            grid.setLayouts(
              hasOrders
                ? grid.layouts.filter(({ i }) => i !== 'orders')
                : [...grid.layouts, { i: 'orders', title: 'Заказы', w: 2 }],
            )
          }
          type="button"
        >
          {hasOrders ? 'Удалить заказы' : 'Добавить заказы'}
        </button>
      </div>
      <BoardGrid
        {...grid.gridProps}
        background={<GridBackground variant="cells" />}
        gap={12}
        getItemLabel={({ title }) => String(title)}
        positionStrategy={({ i }) => ({
          background: i === 'sales' ? '#e8eeff' : '#dcf7ee',
          borderRadius: 10,
          color: '#17233d',
        })}
        renderItem={({ w, h }) => (
          <strong style={{ margin: 10 }}>
            {w} \xd7 {h}
          </strong>
        )}
        rowHeight={80}
      />
    </>
  );
}
`}}},render:function Editor(){let r=(0,s.y)({cols:6,defaultLayouts:[{h:2,i:"sales",title:"Продажи",w:3}]}),e=r.layouts.some(({i:r})=>"orders"===r);return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsxs)("div",{style:{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16},children:[(0,o.jsx)("button",{onClick:()=>r.move("sales",1,0),type:"button",children:"Продажи вправо"}),(0,o.jsx)("button",{onClick:()=>r.resize("sales",0,1,"s"),type:"button",children:"Увеличить высоту"}),(0,o.jsx)("button",{onClick:()=>r.setLayouts(e?r.layouts.filter(({i:r})=>"orders"!==r):[...r.layouts,{i:"orders",title:"Заказы",w:2}]),type:"button",children:e?"Удалить заказы":"Добавить заказы"})]}),(0,o.jsx)(s.i,{...r.gridProps,background:(0,o.jsx)(s.N,{variant:"cells"}),gap:12,getItemLabel:({title:r})=>String(r),positionStrategy:({i:r})=>({background:"sales"===r?"#e8eeff":"#dcf7ee",borderRadius:10,color:"#17233d"}),renderItem:({w:r,h:e})=>(0,o.jsxs)("strong",{style:{margin:10},children:[r," × ",e]}),rowHeight:80})]})}},n={name:"Перенос в группу и обратно",parameters:{docs:{description:{story:"Отправьте «Налоги» в группу «Финансы» кнопкой или перетащите их мышью. Метод `transfer` принимает путь к группе. Параметр `autoGrowGroups` разрешает группе расти при переносе."},source:{code:`import { BoardGrid, createLayout, useBoardGrid } from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';

export function Finance() {
  const grid = useBoardGrid({
    autoGrowGroups: true,
    cols: 8,
    defaultLayouts: [
      {
        children: createLayout([{ h: 2, i: 'income', title: 'Доход', w: 3 }], {
          cols: 5,
          rows: 3,
        }),
        h: 3,
        i: 'finance',
        title: 'Финансы',
        w: 5,
      },
      { h: 2, i: 'tax', title: 'Налоги', w: 2 },
    ],
  });
  const atRoot = grid.layouts.some(({ i }) => i === 'tax');

  return (
    <>
      <button
        onClick={() =>
          grid.transfer(
            'tax',
            atRoot
              ? { autoPlace: true, to: ['finance'] }
              : { from: ['finance'] },
          )
        }
        style={{ marginBottom: 16 }}
        type="button"
      >
        {atRoot ? 'В группу \xabФинансы\xbb' : 'Вернуть на доску'}
      </button>
      <BoardGrid
        {...grid.gridProps}
        autoPlaceOnDrop
        collapsibleGroups
        gap={12}
        getItemLabel={({ title }) => String(title)}
        positionStrategy={({ i, children }) =>
          children
            ? {}
            : {
                background: i === 'tax' ? '#fff1d9' : '#dcf7ee',
                borderRadius: 10,
                color: '#17233d',
              }
        }
        rowHeight={100}
      />
    </>
  );
}
`}}},render:function Finance(){let r=(0,s.y)({autoGrowGroups:!0,cols:8,defaultLayouts:[{children:(0,s.V)([{h:2,i:"income",title:"Доход",w:3}],{cols:5,rows:3}),h:3,i:"finance",title:"Финансы",w:5},{h:2,i:"tax",title:"Налоги",w:2}]}),e=r.layouts.some(({i:r})=>"tax"===r);return(0,o.jsxs)(o.Fragment,{children:[(0,o.jsx)("button",{onClick:()=>r.transfer("tax",e?{autoPlace:!0,to:["finance"]}:{from:["finance"]}),style:{marginBottom:16},type:"button",children:e?"В группу «Финансы»":"Вернуть на доску"}),(0,o.jsx)(s.i,{...r.gridProps,autoPlaceOnDrop:!0,collapsibleGroups:!0,gap:12,getItemLabel:({title:r})=>String(r),positionStrategy:({i:r,children:e})=>e?{}:{background:"tax"===r?"#fff1d9":"#dcf7ee",borderRadius:10,color:"#17233d"},rowHeight:100})]})}},l=["Commands","EditLayout","Transfer"];i.parameters={...i.parameters,docs:{...i.parameters?.docs,source:{originalSource:`{
  args: { showResizeHandles: true },
  name: 'Панель команд',
  parameters: { docs: { source: { code: toolbarSource } } },
}`,...i.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  name: 'Добавление и удаление виджетов',
  parameters: {
    docs: {
      description: {
        story:
          'Добавьте \xabЗаказы\xbb, переместите \xabПродажи\xbb вправо и увеличьте высоту. При удалении через \`setLayouts\` остальные карточки сохраняют размеры и положение.',
      },
      source: { code: editorSource },
    },
  },
  render: Editor,
}`,...d.parameters?.docs?.source}}},n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  name: 'Перенос в группу и обратно',
  parameters: {
    docs: {
      description: {
        story:
          'Отправьте \xabНалоги\xbb в группу \xabФинансы\xbb кнопкой или перетащите их мышью. Метод \`transfer\` принимает путь к группе. Параметр \`autoGrowGroups\` разрешает группе расти при переносе.',
      },
      source: { code: financeSource },
    },
  },
  render: Finance,
}`,...n.parameters?.docs?.source}}}}}]);