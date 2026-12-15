import { DashboardPage } from '../page/DashboardPage';
import { exampleParam, groupsParam, routes } from './constant';

export function DemoRouter() {
  const example = new URLSearchParams(window.location.search).get(exampleParam);
  return (
    <DashboardPage
      config={example === groupsParam ? routes.groups : routes.dashboard}
    />
  );
}
