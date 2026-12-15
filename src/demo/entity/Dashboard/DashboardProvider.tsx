import type { PropsWithChildren } from 'react';
import { DashboardContext } from './context';
import type { useDashboardControls } from './useDashboardControls';
import { type DashboardConfig, useDashboardState } from './useDashboardState';

export function DashboardProvider({
  children,
  config,
  controls: { drafts, ...controls },
}: PropsWithChildren<{
  config: DashboardConfig;
  controls: ReturnType<typeof useDashboardControls>;
}>) {
  const state = useDashboardState(config, drafts);
  return (
    <DashboardContext.Provider value={{ ...state, ...controls }}>
      {children}
    </DashboardContext.Provider>
  );
}
