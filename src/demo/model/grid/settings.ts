import { wrapCompactor } from '../../../components/BoardGrid';
import type { GridSettings } from './constant';

export function gridPolicy({ collision, packing }: GridSettings) {
  const allowOverlap = collision === 'overlap';
  return {
    allowOverlap,
    compactor: !allowOverlap && packing === 'wrap' ? wrapCompactor : undefined,
    compactType:
      allowOverlap || packing === 'none' || packing === 'wrap' ? null : packing,
    preventCollision: collision === 'prevent',
  };
}
