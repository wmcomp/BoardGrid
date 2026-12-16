import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { Icon } from '../Icon';

export function Dialog({
  title,
  close,
  fallbackFocus,
  children,
}: {
  title: string;
  close: () => void;
  fallbackFocus?: () => HTMLElement | null | undefined;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    opener.current = document.activeElement;
    el?.showModal();
    // Close while the dialog is still connected so the browser restores focus.
    return () => el?.close();
  }, []);

  useEffect(() => {
    const el = dialog.current;
    return () => {
      // The same update can remove the opener or mount it under a new parent.
      if (el?.isConnected) return;
      const previous = opener.current;
      const active = document.activeElement;
      if (active !== document.body && active !== previous) return;
      const target =
        previous instanceof HTMLElement &&
        previous !== document.body &&
        previous.isConnected
          ? previous
          : fallbackFocus?.();
      if (!target) return;
      // WebKit can defer focus scrolling until after the next card is revealed.
      if (active !== target) target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    };
  }, [fallbackFocus]);

  return (
    <dialog
      aria-label={title}
      onCancel={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      ref={dialog}
    >
      <header className="panel-title">
        <h2>{title}</h2>
        <button
          aria-label="Закрыть"
          className="icon-button"
          onClick={close}
          type="button"
        >
          <Icon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
