import { Select as AntdSelect, SelectProps as AntdSelectProps } from 'antd';

export interface SelectProps<T = unknown> extends AntdSelectProps<T> {}

export const Select = <T,>(props: SelectProps<T>) => {
  return <AntdSelect<T> {...props} />;
};
