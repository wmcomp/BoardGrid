import { createContext } from 'react';

export const BackgroundRows = createContext<
  | {
      short: readonly { offset: number; row: number }[];
      span: number;
    }
  | undefined
>(undefined);
