import { useRef, useState } from 'react';
import type { KeyboardListener } from './gesture.js';
import type { Presentation } from './props.js';
import type { LayoutItem } from './types.js';

export function useKeyboardAnnouncements<T extends object>(
  getItemLabel: Presentation<T>['getItemLabel'],
  format: Presentation<T>['getKeyboardAnnouncement'],
) {
  const previous = useRef<LayoutItem<T> | undefined>(undefined);
  const [announcement, setAnnouncement] = useState({ text: '', revision: 0 });
  const announce: KeyboardListener<T> = (event, phase) => {
    const { item, handle, cancelled } = event;
    const last = previous.current;
    const unchanged =
      phase === 'update' &&
      last?.x === item.x &&
      last.y === item.y &&
      last.w === item.w &&
      last.h === item.h;
    previous.current = phase === 'stop' ? undefined : item;
    const label = getItemLabel?.(item).trim() || item.i;
    const details = handle
      ? `ширина ${item.w}, высота ${item.h}`
      : `столбец ${item.x + 1}, строка ${item.y + 1}`;
    const result = cancelled
      ? 'Отменено. '
      : phase === 'stop'
        ? 'Подтверждено. '
        : unchanged
          ? 'Без изменений. '
          : '';
    const text = format
      ? format(event, unchanged ? 'unchanged' : phase)
      : `${result}${label}, ${details}.`;
    // Replace the text node so a second blocked step is also announced.
    setAnnouncement(({ revision }) => ({ text, revision: revision + 1 }));
  };
  return { announcement, announce };
}
