export const defaultBreakpoints = Object.freeze({
  lg: 1200,
  md: 996,
  sm: 768,
  xs: 480,
  xxs: 0,
});

export const defaultCols = Object.freeze({
  lg: 12,
  md: 10,
  sm: 6,
  xs: 4,
  xxs: 2,
});

export const emptyLayout = [] as const;

// Bound both recursion depth and work during a synchronous breakpoint change.
export const packingSearch = { maxAttempts: 16384, maxCards: 24 } as const;
