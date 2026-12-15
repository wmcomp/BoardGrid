import { createContext, useContext } from 'react';
import type { useDashboardControls } from './useDashboardControls';
import type { useDashboardState } from './useDashboardState';

export const DashboardContext = createContext<
  | (ReturnType<typeof useDashboardState> &
      ReturnType<typeof useDashboardControls>)
  | null
>(null);

export function useDashboard() {
  const value = useContext(DashboardContext);
  if (!value) throw new Error('useDashboard requires a DashboardProvider');
  return value;
}
