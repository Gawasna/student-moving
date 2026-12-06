import React, { useEffect, useState } from 'react';
import { Modal } from 'antd';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { Button } from './Button';
import { FormField } from './FormField';
import { TextArea } from './Input';
import { LoadingState } from '../patterns/LoadingState';
import styles from './ConfirmDialog.module.css';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  severity?: 'warning' | 'danger';
  confirmText?: string;
  cancelText?: string;
  requireReason?: boolean;
  minReasonLength?: number;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  loading?: boolean;
  loadingText?: string;
  onConfirm: (reason?: string) => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  severity = 'warning',
  confirmText = 'Xác nhận',
  cancelText = 'Hủy bỏ',
  requireReason = false,
  minReasonLength = 5,
  reasonLabel = 'Lý do thực hiện',
  reasonPlaceholder = 'Nhập lý do tối thiểu 5 ký tự...',
  loading = false,
  loadingText,
  onConfirm,
  onCancel,
}) => {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!open) {
      setReason('');
      setReasonError(undefined);
    }
  }, [open]);

  const handleConfirmClick = async () => {
    const trimmed = reason.trim();
    if (requireReason && trimmed.length < minReasonLength) {
      setReasonError(`Vui lòng nhập lý do tối thiểu ${minReasonLength} ký tự.`);
      return;
    }
    setReasonError(undefined);
    await onConfirm(requireReason ? trimmed : undefined);
  };

  const Icon = severity === 'danger' ? ShieldAlert : AlertTriangle;
  const iconToneClass = severity === 'danger' ? styles.iconDanger : styles.iconWarning;

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      closable={!loading}
      mask={{ closable: !loading }}
      keyboard={!loading}
      footer={null}
      destroyOnHidden
      centered
      title={
        <div className={styles.titleRow}>
          <span className={`${styles.iconBadge} ${iconToneClass}`} aria-hidden="true">
            <Icon size={18} />
          </span>
          <span className={styles.titleText}>{title}</span>
        </div>
      }
    >
      <div className={styles.body} aria-busy={loading}>
        {description ? <div className={styles.description}>{description}</div> : null}

        {requireReason ? (
          <FormField
            label={reasonLabel}
            required
            error={reasonError}
            helperText={`Bắt buộc nhập ít nhất ${minReasonLength} ký tự để lưu lịch sử vận hành.`}
          >
            <TextArea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError && e.target.value.trim().length >= minReasonLength) {
                  setReasonError(undefined);
                }
              }}
              placeholder={reasonPlaceholder}
              disabled={loading}
            />
          </FormField>
        ) : null}

        {loading && loadingText ? (
          <div data-testid="confirm-dialog-loading-status">
            <LoadingState variant="inline" tip={loadingText} />
          </div>
        ) : null}

        <div className={styles.actions}>
          <Button
            variant="secondary"
            touchSize="field"
            onClick={onCancel}
            disabled={loading}
          >
            {cancelText}
          </Button>
          <Button
            variant={severity === 'danger' ? 'danger' : 'primary'}
            touchSize="field"
            onClick={handleConfirmClick}
            loading={loading}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
