import React, { useState } from 'react';
import { Alert, Card, Input, Typography, message } from 'antd';
import { KeyRound, LogOut } from 'lucide-react';
import { Button, Stack } from '@/design-system';
import { authService } from '@/services/auth.service';

export interface StaffForceChangePasswordViewProps {
  staffDisplayName: string;
  onCompleted: () => void;
  onLogout: () => void;
}

export const StaffForceChangePasswordView: React.FC<StaffForceChangePasswordViewProps> = ({
  staffDisplayName,
  onCompleted,
  onLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMessage('Vui lòng nhập đầy đủ các trường mật khẩu.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMessage('Mật khẩu mới phải khác mật khẩu khởi tạo.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp.');
      return;
    }

    setIsSubmitting(true);
    const res = await authService.changeStaffPassword({
      currentPassword,
      newPassword,
    });
    setIsSubmitting(false);

    if (res.success) {
      message.success(res.message || 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
      onCompleted();
    } else {
      setErrorMessage(res.error?.message || 'Không thể đổi mật khẩu.');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: '#f5f7fa',
      }}
    >
      <Card style={{ width: '100%', maxWidth: 440 }}>
        <form onSubmit={handleSubmit}>
          <Stack gap="md">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <KeyRound size={22} aria-hidden="true" />
              <Typography.Title level={4} style={{ margin: 0 }}>
                Đổi mật khẩu lần đầu
              </Typography.Title>
            </div>

            <Alert
              type="warning"
              showIcon
              message={`Xin chào ${staffDisplayName}`}
              description="Tài khoản mới cần đổi mật khẩu cá nhân trước khi sử dụng hệ thống. Sau khi đổi xong, bạn sẽ được đăng xuất để đăng nhập lại bằng mật khẩu mới."
            />

            {errorMessage ? <Alert type="error" showIcon message={errorMessage} /> : null}

            <div>
              <Typography.Text strong>Mật khẩu khởi tạo hiện tại</Typography.Text>
              <Input.Password
                style={{ marginTop: 4 }}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu được điều phối viên cấp"
                autoComplete="current-password"
              />
            </div>

            <div>
              <Typography.Text strong>Mật khẩu mới</Typography.Text>
              <Input.Password
                style={{ marginTop: 4 }}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                autoComplete="new-password"
              />
            </div>

            <div>
              <Typography.Text strong>Xác nhận mật khẩu mới</Typography.Text>
              <Input.Password
                style={{ marginTop: 4 }}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                autoComplete="new-password"
              />
            </div>

            <Button htmlType="submit" variant="primary" touchSize="field" loading={isSubmitting}>
              Đổi mật khẩu & Đăng nhập lại
            </Button>

            <Button
              htmlType="button"
              variant="ghost"
              icon={<LogOut size={16} aria-hidden="true" />}
              onClick={onLogout}
            >
              Đăng xuất
            </Button>
          </Stack>
        </form>
      </Card>
    </div>
  );
};
