import React, { useEffect, useRef, useState } from 'react';
import { Modal, message } from 'antd';
import { Camera, Trash2, Upload } from 'lucide-react';
import { Button } from '@/design-system';
import { authService } from '../../../services/auth.service';
import { StaffAvatar } from './StaffAvatar';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export interface StaffAvatarModalProps {
  open: boolean;
  onClose: () => void;
  displayName: string;
  currentAvatarKey?: string | null;
  roleVariant?: 'staff' | 'coordinator';
  onUpdated?: (nextAvatarKey: string | null) => void;
}

export const StaffAvatarModal: React.FC<StaffAvatarModalProps> = ({
  open,
  onClose,
  displayName,
  currentAvatarKey,
  roleVariant = 'staff',
  onUpdated,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  useEffect(() => {
    if (!open) {
      setSelectedFile(null);
    }
  }, [open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      message.error('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      message.error('Kích thước ảnh tối đa 5MB.');
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setIsSubmitting(true);
    try {
      const result = await authService.uploadMyAvatar(selectedFile);
      message.success('Đã cập nhật ảnh đại diện.');
      onUpdated?.(result.avatarKey ?? null);
      onClose();
    } catch (err) {
      message.error((err as Error).message || 'Không thể tải lên ảnh đại diện.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!currentAvatarKey) return;
    setIsSubmitting(true);
    try {
      await authService.deleteMyAvatar();
      message.success('Đã xóa ảnh đại diện.');
      onUpdated?.(null);
      onClose();
    } catch (err) {
      message.error((err as Error).message || 'Không thể xóa ảnh đại diện.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="Cập nhật ảnh đại diện"
      footer={null}
      destroyOnClose
      width={400}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          paddingTop: 12,
        }}
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Xem trước ảnh đại diện"
            style={{
              width: 112,
              height: 112,
              borderRadius: '9999px',
              objectFit: 'cover',
              border: '2px solid #e2e8f0',
            }}
          />
        ) : (
          <StaffAvatar
            avatarKey={currentAvatarKey}
            displayName={displayName}
            size={112}
            roleVariant={roleVariant}
          />
        )}

        <div style={{ textAlign: 'center', fontSize: 13, color: '#64748b' }}>
          Chỉ hiển thị trong nội bộ (Nhân viên &amp; Điều phối viên). Hỗ trợ JPEG, PNG, WebP tối đa 5MB.
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          <Button
            variant="secondary"
            onClick={() => inputRef.current?.click()}
            disabled={isSubmitting}
            icon={<Camera size={15} aria-hidden="true" />}
          >
            Chọn ảnh
          </Button>

          {selectedFile ? (
            <Button
              variant="primary"
              onClick={() => void handleUpload()}
              disabled={isSubmitting}
              icon={<Upload size={15} aria-hidden="true" />}
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu ảnh mới'}
            </Button>
          ) : null}

          {currentAvatarKey && !selectedFile ? (
            <Button
              variant="secondary"
              onClick={() => void handleDelete()}
              disabled={isSubmitting}
              icon={<Trash2 size={15} aria-hidden="true" />}
            >
              Xóa ảnh
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
};
