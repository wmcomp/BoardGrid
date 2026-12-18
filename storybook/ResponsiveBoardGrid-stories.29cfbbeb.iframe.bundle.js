"use strict";(globalThis.rspackChunkboard_grid||=[]).push([["s"],{"./stories/ResponsiveBoardGrid.stories.ts"(e,r,s){s.r(r),s.d(r,{Breakpoints:()=>d,__namedExportsOrder:()=>n,default:()=>i});var t=s("./node_modules/react/jsx-runtime.js"),a=s("./lib/index.js");s("./lib/style.css");var o=s("./node_modules/react/index.js"),i={component:function Reports({readOnly:e=!1}){let[r,s]=(0,o.useState)(720),[i,d]=(0,o.useState)({narrow:[{i:"Выручка"},{i:"Расходы"}],wide:[{i:"Выручка",w:2},{i:"Расходы",w:1}]});return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsxs)("label",{children:["Максимальная ширина — ",r," px",(0,t.jsx)("input",{max:720,min:280,onChange:e=>s(e.target.valueAsNumber),style:{display:"block",marginBlock:16,width:"100%"},type:"range",value:r})]}),(0,t.jsx)("div",{style:{maxWidth:r},children:(0,t.jsx)(a.x,{breakpoints:{narrow:0,wide:480},cols:{narrow:1,wide:3},gap:12,layouts:i,onChange:d,readOnly:e,renderItem:({i:e})=>(0,t.jsx)("strong",{style:{background:"Выручка"===e?"#dcf7ee":"#fff1d9",borderRadius:10,color:"#17233d",display:"grid",flex:1,placeItems:"center"},children:e}),rowHeight:104})})]})},parameters:{docs:{description:{component:"Уменьшите ширину контейнера ползунком. При ширине меньше 480 px карточки выстроятся в одну колонку. Переставьте их и верните прежнюю ширину. Для каждого варианта `onChange` сохраняет отдельную раскладку."},source:{code:`import { ResponsiveBoardGrid, type ResponsiveLayouts } from 'board-grid';
import 'board-grid/style.css';
import { useState } from 'react';

export function Reports({ readOnly = false }) {
  const [width, setWidth] = useState(720);
  const [layouts, setLayouts] = useState<ResponsiveLayouts>({
    narrow: [{ i: 'Выручка' }, { i: 'Расходы' }],
    wide: [
      { i: 'Выручка', w: 2 },
      { i: 'Расходы', w: 1 },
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
          cols={{ narrow: 1, wide: 3 }}
          gap={12}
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
`}}},title:"ResponsiveBoardGrid"};let d={args:{readOnly:!1},name:"Ширина контейнера"},n=["Breakpoints"];d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: { readOnly: false },
  name: 'Ширина контейнера',
}`,...d.parameters?.docs?.source}}}}}]);