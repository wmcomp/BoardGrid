import { DashboardPage } from '../page/DashboardPage';
import { DemoPage } from '../page/DemoPage';
import { GridExamplePage } from '../page/GridExamplePage';
import { featuresParam, virtualParam } from './constant';
import { usePreset } from './usePreset';

export function DemoRouter() {
  const { config, hrefFor, navigation, onBack, page } = usePreset();
  return (
    <DemoPage dashboard={page ? undefined : config}>
      {page ? (
        <GridExamplePage
          navigation={navigation}
          onBack={onBack}
          virtual={page === virtualParam}
        />
      ) : (
        <DashboardPage
          featuresHref={hrefFor(featuresParam)}
          navigation={navigation}
          virtualHref={hrefFor(virtualParam)}
        />
      )}
    </DemoPage>
  );
}
