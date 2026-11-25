import React from 'react';
import { Modal } from 'antd';
import { Trash2 } from 'lucide-react';
import { Button, Text } from '@/design-system';

export interface DeleteItemModalProps {
  open: boolean;
  itemName: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export const DeleteItemModal: React.FC<DeleteItemModalProps> = ({
  open,
  itemName,
  onConfirm,
  onCancel,
  loading = false,
}) => {
  return (
    <Modal
      open={open}
      onCancel={onCancel}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Trash2 size={18} color="var(--color-danger)" aria-hidden="true" />
          <span>Xác nhận xóa đồ đạc</span>
        </span>
      }
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
          <Button
            variant="default"
            onClick={onCancel}
            disabled={loading}
            style={{ minHeight: 44, minWidth: 96 }}
          >
            Hủy bỏ
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            loading={loading}
            style={{ minHeight: 44, minWidth: 112 }}
          >
            Xác nhận xóa
          </Button>
        </div>
      }
    >
      <Text>
        Bạn có chắc chắn muốn xóa món đồ <strong>{itemName}</strong> khỏi danh sách kiểm kê? Thao tác này sẽ xóa các ghi nhận tình trạng liên quan.
      </Text>
    </Modal>
  );
};
