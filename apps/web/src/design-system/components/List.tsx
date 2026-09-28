import React from 'react';
import { List as AntdList, ListProps as AntdListProps } from 'antd';

export interface ListItemProps {
  id?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  status?: React.ReactNode;
  metadata?: React.ReactNode;
  action?: React.ReactNode;
  onClick?: () => void;
}

export const ListItem: React.FC<ListItemProps> = ({
  title,
  subtitle,
  status,
  metadata,
  action,
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      style={{
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: 'var(--border-default)',
        backgroundColor: 'var(--color-surface)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        cursor: onClick ? 'pointer' : 'default',
        gap: 'var(--space-3)',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: '2px' }}>
          <span style={{ fontWeight: 600, fontSize: 'var(--font-size-body)' }}>{title}</span>
          {status}
        </div>
        {subtitle && (
          <div style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', marginBottom: '2px' }}>
            {subtitle}
          </div>
        )}
        {metadata && (
          <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--color-text-muted)' }}>
            {metadata}
          </div>
        )}
      </div>

      {action && <div style={{ flexShrink: 0 }}>{action}</div>}
    </div>
  );
};

export interface ListProps<T> extends AntdListProps<T> {}

export const List = <T,>(props: ListProps<T>) => {
  return <AntdList<T> bordered style={{ backgroundColor: 'var(--color-surface)', borderRadius: 'var(--radius-md)' }} {...props} />;
};
