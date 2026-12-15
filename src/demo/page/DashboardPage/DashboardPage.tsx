import {
  DashboardCanvas,
  type DashboardConfig,
  DashboardDialogs,
  DashboardHeader,
  DashboardProvider,
  DashboardToolbar,
} from '../../entity/Dashboard';

export function DashboardPage({ config }: { config: DashboardConfig }) {
  return (
    <DashboardProvider config={config} key={config.storageKey}>
      <DashboardHeader />
      <main className="shell">
        <DashboardToolbar />
        <DashboardCanvas />
        <footer>Демонстрационные данные</footer>
      </main>
      <DashboardDialogs />
    </DashboardProvider>
  );
}
