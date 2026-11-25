import React, { useState } from 'react';
import { Alert } from 'antd';
import { Minus, Plus, PackagePlus } from 'lucide-react';
import { Box, Button, FormField, Input, Stack } from '@/design-system';
import styles from '../FieldExecutionPage.module.css';

export interface InventoryQuickAddFormProps {
  onAdd: (name: string, quantity: number) => Promise<void> | void;
  disabled?: boolean;
}

export const InventoryQuickAddForm: React.FC<InventoryQuickAddFormProps> = ({
  onAdd,
  disabled = false,
}) => {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateName = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) return 'Vui lòng nhập tên đồ đạc.';
    if (trimmed.length > 255) return 'Tên đồ đạc tối đa 255 ký tự.';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateName(name);
    if (err) {
      setNameError(err);
      setSubmitError(err);
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setSubmitError('Số lượng phải là số nguyên lớn hơn 0.');
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);
      await onAdd(name.trim(), quantity);
      setName('');
      setQuantity(1);
      setNameError(null);
      if (typeof document !== 'undefined') {
        document.getElementById('quick-add-item-name')?.focus();
      }
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Không thể thêm đồ đạc.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box padding="md" className={styles.quickAddBox}>
      <form onSubmit={handleSubmit} noValidate>
        <Stack gap="sm">
          {submitError && <Alert type="error" message={submitError} showIcon />}

          <div className={styles.quickAddRow}>
            <div className={styles.quickAddName}>
              <FormField label="Tên đồ đạc" error={nameError ?? undefined} required>
                <Input
                  id="quick-add-item-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(validateName(e.target.value));
                  }}
                  onBlur={() => setNameError(validateName(name))}
                  placeholder="Ví dụ: Tủ lạnh mini, Thùng sách..."
                  disabled={disabled || submitting}
                  style={{ minHeight: 44 }}
                />
              </FormField>
            </div>

            <div className={styles.quickAddQty}>
              <FormField label="Số lượng">
                <div className={styles.qtyStepper}>
                  <Button
                    htmlType="button"
                    variant="default"
                    aria-label="Giảm số lượng"
                    disabled={disabled || submitting || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    style={{ minWidth: 44, minHeight: 44, padding: 0 }}
                  >
                    <Minus size={16} aria-hidden="true" />
                  </Button>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="\d*"
                    aria-label="Số lượng đồ đạc"
                    value={String(quantity)}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D+/g, '');
                      const parsed = digits ? parseInt(digits, 10) : 1;
                      setQuantity(Math.max(1, parsed));
                    }}
                    disabled={disabled || submitting}
                    style={{ width: 64, minHeight: 44, textAlign: 'center' }}
                  />
                  <Button
                    htmlType="button"
                    variant="default"
                    aria-label="Tăng số lượng"
                    disabled={disabled || submitting}
                    onClick={() => setQuantity((q) => q + 1)}
                    style={{ minWidth: 44, minHeight: 44, padding: 0 }}
                  >
                    <Plus size={16} aria-hidden="true" />
                  </Button>
                </div>
              </FormField>
            </div>
          </div>

          <Button
            htmlType="submit"
            variant="primary"
            loading={submitting}
            disabled={disabled}
            icon={<PackagePlus size={18} aria-hidden="true" />}
            style={{ minHeight: 48, width: '100%' }}
          >
            Thêm vào danh mục
          </Button>
        </Stack>
      </form>
    </Box>
  );
};
