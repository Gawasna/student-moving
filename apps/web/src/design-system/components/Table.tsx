import { Table as AntdTable, TableProps as AntdTableProps } from 'antd';

export interface TableProps<T = Record<string, unknown>> extends AntdTableProps<T> {}

export const Table = <T extends object>(props: TableProps<T>) => {
  return (
    <AntdTable<T>
      size="middle"
      scroll={{ x: 'max-content' }}
      bordered
      pagination={props.pagination ?? { pageSize: 10, showSizeChanger: false }}
      {...props}
    />
  );
};
