import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/design-system';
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
    <Button
      variant="secondary"
      touchSize="field"
      className={styles.roleCard}
      onClick={() => onSelect(role)}
      disabled={disabled}
      aria-label={`Đăng nhập với vai trò ${title}`}
    >
      <span className={styles.roleCardInner}>
        <span className={styles.roleCardContent}>
          {icon ? (
            <span className={styles.roleIconWrapper} aria-hidden="true">
              {icon}
            </span>
          ) : null}
          <span className={styles.roleTextGroup}>
            <span className={styles.roleTitle}>{title}</span>
            <span className={styles.roleDescription}>{description}</span>
          </span>
        </span>
        <span className={styles.roleAffordance} aria-hidden="true">
          <ArrowRight size={18} />
        </span>
      </span>
    </Button>
  );
};
