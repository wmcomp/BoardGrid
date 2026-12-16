import type { DemoNavigation } from '../../components/DemoHeader';
import {
  DashboardCanvas,
  DashboardDialogs,
  DashboardHeader,
  DashboardToolbar,
} from '../../entity/Dashboard';

export function DashboardPage({
  navigation,
  featuresHref,
  virtualHref,
}: {
  navigation: DemoNavigation;
  featuresHref: string;
  virtualHref: string;
}) {
  return (
    <>
      <DashboardHeader navigation={navigation} />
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
          </a>{' '}
          ·{' '}
          <a href={virtualHref} rel="noopener noreferrer" target="_blank">
            Виртуализация
            <span className="visually-hidden">
              {' '}
              (откроется в новой вкладке)
            </span>
          </a>
        </footer>
      </main>
      <DashboardDialogs />
    </>
  );
}
