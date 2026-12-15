import { DashboardPage } from '../page/DashboardPage';
import { usePreset } from './usePreset';

export function DemoRouter() {
  const config = usePreset();
  return <DashboardPage config={config} />;
}
