import {
  DashboardCanvas,
  type DashboardConfig,
  DashboardDialogs,
  DashboardHeader,
  DashboardProvider,
  DashboardToolbar,
  useDashboardControls,
} from '../../entity/Dashboard';

export function DashboardPage({
  config,
  featuresHref,
}: {
  config: DashboardConfig;
  featuresHref: string;
}) {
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
        <footer>
          Демонстрационные данные ·{' '}
          <a href={featuresHref} rel="noopener noreferrer" target="_blank">
            Возможности сетки
            <span className="visually-hidden">
              {' '}
              (откроется в новой вкладке)
            </span>
          </a>
        </footer>
      </main>
      <DashboardDialogs />
    </DashboardProvider>
  );
}
