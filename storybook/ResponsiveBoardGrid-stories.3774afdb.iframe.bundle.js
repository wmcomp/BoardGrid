"use strict";(globalThis.rspackChunk_vauweb_board_grid||=[]).push([["s8"],{"./stories/ResponsiveBoardGrid.stories.ts"(e,t,a){a.r(t),a.d(t,{Breakpoints:()=>n,Measured:()=>d,__namedExportsOrder:()=>c,default:()=>i});var r=a("./node_modules/react/jsx-runtime.js"),o=a("./lib/index.js");a("./lib/style.css");var s=a("./node_modules/react/index.js"),i={component:function Reports({readOnly:e=!1}){let[t,a]=(0,s.useState)(720),[i,n]=(0,s.useState)({wide:[{h:1,i:"Выручка",w:8,x:0,y:0},{h:1,i:"Расходы",w:4,x:8,y:0}]});return(0,r.jsxs)(r.Fragment,{children:[(0,r.jsxs)("label",{children:["Максимальная ширина — ",t," px",(0,r.jsx)("input",{max:720,min:280,onChange:e=>a(e.target.valueAsNumber),style:{display:"block",marginBlock:16,width:"100%"},type:"range",value:t})]}),(0,r.jsx)("div",{style:{maxWidth:t},children:(0,r.jsx)(o.x,{breakpoints:{narrow:0,wide:480},cols:{narrow:1,wide:12},containerPadding:{narrow:8,wide:[24,16]},gap:{narrow:8,wide:[16,12]},layouts:i,onChange:n,readOnly:e,renderItem:({i:e})=>(0,r.jsx)("strong",{style:{background:"Выручка"===e?"#dcf7ee":"#fff1d9",borderRadius:10,color:"#17233d",display:"grid",flex:1,placeItems:"center"},children:e}),rowHeight:104})})]})},parameters:{docs:{description:{component:"Уменьшите ширину контейнера ползунком. При ширине меньше 480 px доска построит одну колонку по данным широкой раскладки. Переставьте карточки и верните прежнюю ширину. Для каждого варианта `onChange` сохраняет отдельную раскладку."}}},title:"ResponsiveBoardGrid"};let n={args:{readOnly:!1},name:"Ширина контейнера",parameters:{docs:{source:{code:`import {
  ResponsiveBoardGrid,
  type ResponsiveLayouts,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function Reports({ readOnly = false }) {
  const [width, setWidth] = useState(720);
  const [layouts, setLayouts] = useState<ResponsiveLayouts>({
    wide: [
      { h: 1, i: 'Выручка', w: 8, x: 0, y: 0 },
      { h: 1, i: 'Расходы', w: 4, x: 8, y: 0 },
    ],
  });

  return (
    <>
      <label>
        Максимальная ширина — {width} px
        <input
          max={720}
          min={280}
          onChange={(event) => setWidth(event.target.valueAsNumber)}
          style={{ display: 'block', marginBlock: 16, width: '100%' }}
          type="range"
          value={width}
        />
      </label>
      <div style={{ maxWidth: width }}>
        <ResponsiveBoardGrid
          breakpoints={{ narrow: 0, wide: 480 }}
          cols={{ narrow: 1, wide: 12 }}
          containerPadding={{ narrow: 8, wide: [24, 16] }}
          gap={{ narrow: 8, wide: [16, 12] }}
          layouts={layouts}
          onChange={setLayouts}
          readOnly={readOnly}
          renderItem={({ i }) => (
            <strong
              style={{
                background: i === 'Выручка' ? '#dcf7ee' : '#fff1d9',
                borderRadius: 10,
                color: '#17233d',
                display: 'grid',
                flex: 1,
                placeItems: 'center',
              }}
            >
              {i}
            </strong>
          )}
          rowHeight={104}
        />
      </div>
    </>
  );
}
`}}}},d={name:"Измерение через useResponsiveLayout",parameters:{docs:{description:{story:"Измените ширину ползунком и проследите за числом колонок. Хук `useResponsiveLayout` измеряет контейнер через `containerRef` и передаёт активную раскладку в `BoardGrid`."},source:{code:`import {
  BoardGrid,
  GridBackground,
  type ResponsiveLayouts,
  useResponsiveLayout,
} from '@vauweb/board-grid';
import '@vauweb/board-grid/style.css';
import { useState } from 'react';

export function MeasuredBoard() {
  const [width, setWidth] = useState(100);
  const [layouts, setLayouts] = useState<ResponsiveLayouts>({
    lg: [{ h: 2, i: 'visits', title: 'Посещения', w: 6 }],
  });
  const active = useResponsiveLayout({
    gap: 8,
    layouts,
    onChange: setLayouts,
    rowHeight: 80,
  });

  return (
    <>
      <label>
        Ширина контейнера — {width} %
        <input
          max={100}
          min={35}
          onChange={(event) => setWidth(event.target.valueAsNumber)}
          style={{ display: 'block', marginBlock: 12, width: '100%' }}
          type="range"
          value={width}
        />
      </label>
      <output>
        {Math.round(active.width)} px \xb7 {active.breakpoint} \xb7 Колонок:{' '}
        {active.cols}
      </output>
      <section
        ref={active.containerRef}
        style={{ marginTop: 12, width: \`$\{width}%\` }}
      >
        <BoardGrid
          background={<GridBackground variant="cells" />}
          cellSize={active.cellSize}
          cols={active.cols}
          containerPadding={active.containerPadding}
          gap={active.gap}
          getItemLabel={({ title }) => String(title)}
          layoutKey={active.breakpoint}
          layouts={active.boardInput}
          onChange={active.onChange}
          positionStrategy={() => ({
            background: '#e8eeff',
            borderRadius: 10,
            color: '#17233d',
          })}
          rowHeight={80}
        />
      </section>
    </>
  );
}
`}}},render:function MeasuredBoard(){let[e,t]=(0,s.useState)(100),[a,i]=(0,s.useState)({lg:[{h:2,i:"visits",title:"Посещения",w:6}]}),n=(0,o.s)({gap:8,layouts:a,onChange:i,rowHeight:80});return(0,r.jsxs)(r.Fragment,{children:[(0,r.jsxs)("label",{children:["Ширина контейнера — ",e," %",(0,r.jsx)("input",{max:100,min:35,onChange:e=>t(e.target.valueAsNumber),style:{display:"block",marginBlock:12,width:"100%"},type:"range",value:e})]}),(0,r.jsxs)("output",{children:[Math.round(n.width)," px · ",n.breakpoint," · Колонок:"," ",n.cols]}),(0,r.jsx)("section",{ref:n.containerRef,style:{marginTop:12,width:`${e}%`},children:(0,r.jsx)(o.i,{background:(0,r.jsx)(o.N,{variant:"cells"}),cellSize:n.cellSize,cols:n.cols,containerPadding:n.containerPadding,gap:n.gap,getItemLabel:({title:e})=>String(e),layoutKey:n.breakpoint,layouts:n.boardInput,onChange:n.onChange,positionStrategy:()=>({background:"#e8eeff",borderRadius:10,color:"#17233d"}),rowHeight:80})})]})}},c=["Breakpoints","Measured"];n.parameters={...n.parameters,docs:{...n.parameters?.docs,source:{originalSource:`{
  args: { readOnly: false },
  name: 'Ширина контейнера',
  parameters: { docs: { source: { code: reportsSource } } },
}`,...n.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  name: 'Измерение через useResponsiveLayout',
  parameters: {
    docs: {
      description: {
        story:
          'Измените ширину ползунком и проследите за числом колонок. Хук \`useResponsiveLayout\` измеряет контейнер через \`containerRef\` и передаёт активную раскладку в \`BoardGrid\`.',
      },
      source: { code: measuredSource },
    },
  },
  render: MeasuredBoard,
}`,...d.parameters?.docs?.source}}}}}]);