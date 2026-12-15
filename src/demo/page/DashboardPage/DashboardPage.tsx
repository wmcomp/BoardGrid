import {
  DashboardCanvas,
  type DashboardConfig,
  DashboardDialogs,
  DashboardHeader,
  DashboardProvider,
  DashboardToolbar,
  useDashboardControls,
} from '../../entity/Dashboard';

export function DashboardPage({ config }: { config: DashboardConfig }) {
  const controls = useDashboardControls(config.storageKey);
  return (
    <DashboardProvider
      config={config}
      controls={controls}
      key={config.storageKey}
    >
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
