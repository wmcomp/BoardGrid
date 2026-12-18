"use strict";(globalThis.rspackChunkboard_grid||=[]).push([["z"],{"./stories/useBoardGrid.stories.ts"(r,e,o){o.r(e),o.d(e,{Commands:()=>d,__namedExportsOrder:()=>a,default:()=>i});var t=o("./node_modules/react/jsx-runtime.js"),s=o("./lib/index.js");o("./lib/style.css");var i={component:function Toolbar({showResizeHandles:r=!0}){let e=[{i:"Отчёт",w:2}],o=(0,s.y)({cols:4,defaultLayouts:e,rows:2}),[i]=o.layouts;return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsxs)("div",{style:{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16},children:[(0,t.jsx)("button",{disabled:0===i.x,onClick:()=>o.move(i.i,-1,0),type:"button",children:"Влево"}),(0,t.jsx)("button",{disabled:i.x+i.w===4,onClick:()=>o.move(i.i,1,0),type:"button",children:"Вправо"}),(0,t.jsx)("button",{disabled:i.x+i.w===4,onClick:()=>o.resize(i.i,1,0),type:"button",children:"Расширить"}),(0,t.jsx)("button",{onClick:()=>o.setLayouts(e),type:"button",children:"Сбросить"})]}),(0,t.jsx)(s.i,{...o.gridProps,background:(0,t.jsx)(s.N,{variant:"cells"}),gap:10,rowHeight:96,showResizeHandles:r,children:(0,t.jsxs)(s.j,{layout:i,style:{background:"#dcf7ee",borderRadius:10,color:"#135c4c",justifyContent:"center",padding:16},children:[(0,t.jsx)("strong",{children:i.i}),i.w," × ",i.h]})})]})},parameters:{docs:{description:{component:"Перемещайте и расширяйте отчёт кнопками или мышью. Хук хранит раскладку и передаёт её доске через `gridProps`. Команды `move` и `resize` принимают смещение в ячейках, а `setLayouts` заменяет раскладку целиком."},source:{code:`import { BoardCard, BoardGrid, GridBackground, useBoardGrid } from 'board-grid';
import 'board-grid/style.css';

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
`}}},title:"useBoardGrid"};let d={args:{showResizeHandles:!0},name:"Панель команд"},a=["Commands"];d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: { showResizeHandles: true },
  name: 'Панель команд',
}`,...d.parameters?.docs?.source}}}}}]);