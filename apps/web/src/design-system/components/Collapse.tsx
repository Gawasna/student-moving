import { Collapse as AntdCollapse, CollapseProps as AntdCollapseProps } from 'antd';

export interface CollapseProps extends AntdCollapseProps {}

export const Collapse: React.FC<CollapseProps> = (props) => {
  return (
    <AntdCollapse
      bordered
      style={{
        backgroundColor: 'var(--color-surface)',
        borderRadius: 'var(--radius-md)',
        borderColor: 'var(--color-border)',
      }}
      {...props}
    />
  );
};
