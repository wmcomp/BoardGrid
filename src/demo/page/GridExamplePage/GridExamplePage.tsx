import { Icon } from '../../components/Icon';
import { GridExample } from '../../entity/GridExample';

export function GridExamplePage({ onBack }: { onBack: () => void }) {
  return (
    <>
      <header className="topbar">
        <div className="shell">
          <div className="brand">
            <Icon name="board" size={28} />
            BoardGrid
          </div>
          <div className="tools">
            <button className="btn" onClick={onBack} type="button">
              <Icon name="undo" />К дашборду
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        <GridExample />
      </main>
    </>
  );
}
