import React from 'react';
import { ArrowRightOutlined } from '@ant-design/icons';
import styles from './StaffEntryPage.module.css';

export interface RoleOptionProps {
  role: 'staff' | 'coordinator';
  title: string;
  description: string;
  icon?: React.ReactNode;
  onSelect: (role: 'staff' | 'coordinator') => void;
  disabled?: boolean;
}

export const RoleOption: React.FC<RoleOptionProps> = ({
  role,
  title,
  description,
  icon,
  onSelect,
  disabled = false,
}) => {
  return (
    <button
      type="button"
      className={styles.roleCard}
      onClick={() => onSelect(role)}
      disabled={disabled}
      aria-label={`Đăng nhập với vai trò ${title}`}
    >
      <div className={styles.roleCardContent}>
        {icon && <div className={styles.roleIconWrapper}>{icon}</div>}
        <div className={styles.roleTextGroup}>
          <div className={styles.roleTitle}>{title}</div>
          <div className={styles.roleDescription}>{description}</div>
        </div>
      </div>
      <div className={styles.roleAffordance}>
        <ArrowRightOutlined className={styles.arrowIcon} />
      </div>
    </button>
  );
};
