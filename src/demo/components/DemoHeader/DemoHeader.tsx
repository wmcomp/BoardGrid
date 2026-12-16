import type { ReactNode } from 'react';
import { Icon } from '../Icon';
import type { DemoNavigation } from './types';

export function DemoHeader({
  navigation,
  settings,
  children,
  notice,
}: {
  navigation: DemoNavigation;
  settings?: ReactNode;
  children: ReactNode;
  notice?: ReactNode;
}) {
  return (
    <header className="topbar">
      <div className="shell">
        <div className="brand">
          <svg aria-hidden="true" height="30" viewBox="0 0 30 30" width="30">
            <rect fill="#3457ef" height="17" rx="3" width="13" x="0" y="0" />
            <rect fill="#8ba3ff" height="10" rx="3" width="13" x="16" y="0" />
            <rect fill="#8ba3ff" height="10" rx="3" width="13" x="0" y="20" />
            <rect fill="#3457ef" height="17" rx="3" width="13" x="16" y="13" />
          </svg>
          BoardGrid
        </div>
        <div className="grid-tools">
          <label className="btn select-control preset">
            <Icon name={navigation.grouped ? 'folder' : 'board'} size={17} />
            <select
              aria-label="Пресет"
              onChange={(event) =>
                navigation.onChange(event.currentTarget.value)
              }
              ref={navigation.selectRef}
              value={navigation.value}
            >
              {navigation.options.map(({ label, value }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <Icon name="down" size={15} />
          </label>
          {settings}
        </div>
        <div className="tools">{children}</div>
      </div>
      {notice}
    </header>
  );
}
