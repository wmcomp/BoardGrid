import { fail } from 'node:assert/strict';

// Count accesses to a field without changing its value. Inspect counts before
// checking the output, since the engine can reuse objects from the input.
// An optional limit interrupts repeated scans before a large input finishes.
export function readCounter(limit = Infinity) {
  let reads = 0;
  function track<T extends object>(value: T, key: keyof T): T {
    return new Proxy(value, {
      get(target, property, receiver) {
        if (property === key && ++reads > limit)
          fail(`More than ${limit} reads of ${String(key)}`);
        return Reflect.get(target, property, receiver);
      },
    });
  }
  return { count: () => reads, track };
}
