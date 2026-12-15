import type { PropsWithChildren } from 'react';
import { DashboardContext } from './context';
import { type DashboardConfig, useDashboardState } from './useDashboardState';

export function DashboardProvider({
  children,
  config,
}: PropsWithChildren<{ config: DashboardConfig }>) {
  const state = useDashboardState(config);
  return (
    <DashboardContext.Provider value={state}>
      {children}
    </DashboardContext.Provider>
  );
}
