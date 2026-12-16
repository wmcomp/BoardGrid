import type { PropsWithChildren } from 'react';
import {
  type DashboardConfig,
  DashboardProvider,
  useDashboardControls,
} from '../../entity/Dashboard';

export function DemoPage({
  children,
  dashboard,
}: PropsWithChildren<{ dashboard?: DashboardConfig }>) {
  // Keep unsaved dashboard drafts while visiting the standalone examples.
  const controls = useDashboardControls();
  if (!dashboard) return children;
  return (
    <DashboardProvider
      config={dashboard}
      controls={controls}
      key={dashboard.storageKey}
    >
      {children}
    </DashboardProvider>
  );
}
