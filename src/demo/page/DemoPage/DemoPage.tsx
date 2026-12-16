import { Dashboard, DashboardProvider } from '../../entity/Dashboard';

export function DemoPage() {
  return (
    <DashboardProvider>
      <Dashboard />
    </DashboardProvider>
  );
}
