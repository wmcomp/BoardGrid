import { DashboardPage } from '../page/DashboardPage';
import { GridExamplePage } from '../page/GridExamplePage';
import { exampleParam, featuresParam, returnPresetParam } from './constant';
import { usePreset } from './usePreset';

export function DemoRouter() {
  const config = usePreset();
  const url = new URL(window.location.href);
  url.searchParams.delete(returnPresetParam);
  if (url.searchParams.get(exampleParam) === featuresParam) {
    if (config.param === null) url.searchParams.delete(exampleParam);
    else url.searchParams.set(exampleParam, config.param);
    return <GridExamplePage onBack={() => window.location.assign(url.href)} />;
  }
  url.searchParams.set(exampleParam, featuresParam);
  if (config.param !== null)
    url.searchParams.set(returnPresetParam, config.param);
  return <DashboardPage config={config} featuresHref={url.href} />;
}
