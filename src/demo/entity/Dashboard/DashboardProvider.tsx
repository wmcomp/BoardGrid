import type { PropsWithChildren } from 'react';
import { DashboardContext } from './context';
import { useDashboardState } from './useDashboardState';

export function DashboardProvider({ children }: PropsWithChildren) {
  const state = useDashboardState();
  return (
    <DashboardContext.Provider value={state}>
      {children}
    </DashboardContext.Provider>
  );
}
