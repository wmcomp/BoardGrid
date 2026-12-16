import type { ReactNode } from 'react';
import { DemoHeader, type DemoNavigation } from '../../components/DemoHeader';
import { Icon } from '../../components/Icon';
import { GridExample } from '../../entity/GridExample';
import { VirtualExample } from '../../entity/VirtualExample';

export function GridExamplePage({
  navigation,
  onBack,
  virtual,
}: {
  navigation: DemoNavigation;
  onBack: () => void;
  virtual: boolean;
}) {
  const renderHeader = (settings?: ReactNode) => (
    <DemoHeader navigation={navigation} settings={settings}>
      <button className="btn" onClick={onBack} type="button">
        <Icon name="undo" />К дашборду
      </button>
    </DemoHeader>
  );
  if (virtual) return <VirtualExample renderHeader={renderHeader} />;
  return (
    <>
      {renderHeader()}
      <main className="shell">
        <GridExample />
      </main>
    </>
  );
}
