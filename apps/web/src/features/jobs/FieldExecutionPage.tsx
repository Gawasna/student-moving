import React, { useState } from 'react';
import {
  FieldShell,
  Box,
  Stack,
  Inline,
  Text,
  Button,
  StatusBadge,
  FormField,
  Input,
} from '@/design-system';
import {
  JobStatus,
  ItemCondition,
  InspectionCheckpoint,
  JobModel,
  ItemModel,
} from '@student-moving/shared';

export interface FieldExecutionPageProps {
  job: JobModel;
  onBack: () => void;
  onQueueMutation: (type: string, payload: unknown) => void;
  isOffline: boolean;
}

export const FieldExecutionPage: React.FC<FieldExecutionPageProps> = ({
  job: initialJob,
  onBack,
  onQueueMutation,
}) => {
  const [job, setJob] = useState<JobModel>(initialJob);
  const [step, setStep] = useState<number>(2); // Default to inventory step for operational speed
  const [newItemName, setNewItemName] = useState('');
  const [signerName, setSignerName] = useState('Nguyễn Văn A (Sinh viên)');

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    const newItem: ItemModel = {
      id: `local-item-${Date.now()}`,
      jobId: job.id,
      name: newItemName.trim(),
      quantity: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      inspections: [],
    };

    setJob((prev) => ({
      ...prev,
      items: [...(prev.items || []), newItem],
    }));

    onQueueMutation('CREATE_ITEM', {
      jobId: job.id,
      itemId: newItem.id,
      name: newItem.name,
      quantity: 1,
    });

    setNewItemName('');
  };

  const handleUpdateInspection = (
    itemId: string,
    checkpoint: InspectionCheckpoint,
    condition: ItemCondition
  ) => {
    setJob((prev) => {
      const items = (prev.items || []).map((item) => {
        if (item.id === itemId) {
          const currentInspections = item.inspections || [];
          const filtered = currentInspections.filter((i) => i.checkpoint !== checkpoint);
          return {
            ...item,
            inspections: [
              ...filtered,
              {
                id: `insp-${Date.now()}`,
                itemId,
                checkpoint,
                quantity: item.quantity,
                condition,
                note: null,
                inspectedAt: new Date().toISOString(),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
          };
        }
        return item;
      });
      return { ...prev, items };
    });

    onQueueMutation('INSPECT_ITEM', {
      itemId,
      checkpoint,
      condition,
      inspectedAt: new Date().toISOString(),
    });
  };

  const handleCompleteJob = () => {
    setJob((prev) => ({
      ...prev,
      status: JobStatus.COMPLETED,
      deliveryAt: new Date().toISOString(),
    }));

    onQueueMutation('COMPLETE_JOB', {
      jobId: job.id,
      confirmedByName: signerName,
      confirmedAt: new Date().toISOString(),
    });

    setStep(5);
  };

  // Job Context Header rendering
  const jobContext = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
      <div>
        <Inline gap="xs">
          <Text variant="caption" weight="medium">Mã Job:</Text>
          <Text variant="code">{job.id.slice(0, 8)}</Text>
        </Inline>
        <div style={{ fontSize: 'var(--font-size-body-sm)', marginTop: '2px' }}>
          <strong>Khách:</strong> {job.booking?.customer?.displayName || 'Sinh viên'} ({job.booking?.customer?.phone || '0901234567'})
        </div>
      </div>
      <div>
        <StatusBadge status={job.status} />
      </div>
    </div>
  );

  return (
    <FieldShell
      jobContext={jobContext}
      stepNumber={step}
      totalSteps={4}
      stepTitle={
        step === 1
          ? 'Check-in điểm lấy đồ'
          : step === 2
          ? 'Kiểm kê tài sản (Pickup Inventory)'
          : step === 3
          ? 'Đối chiếu bàn giao (Delivery Inspection)'
          : 'Ký nhận và hoàn tất dịch vụ'
      }
      stepDescription={
        step === 1
          ? 'Xác nhận đã có mặt tại địa chỉ sinh viên yêu cầu chuyển đồ.'
          : step === 2
          ? 'Ghi nhận danh sách đồ đạc và đánh giá tình trạng trước khi bốc xếp.'
          : step === 3
          ? 'Đối chiếu đồ đạc tại nơi ở mới và kiểm tra tình trạng sau vận chuyển.'
          : 'Sinh viên ký tên xác nhận hoàn tất dịch vụ an toàn.'
      }
      secondaryActions={
        <Button variant="default" onClick={onBack}>
          Quay lại danh sách
        </Button>
      }
      primaryAction={
        step === 1 ? (
          <Button variant="primary" onClick={() => setStep(2)}>
            Xác nhận đến nơi & Bắt đầu kiểm kê
          </Button>
        ) : step === 2 ? (
          <Button variant="primary" onClick={() => setStep(3)}>
            Hoàn tất lấy đồ → Chuyển sang bàn giao
          </Button>
        ) : step === 3 ? (
          <Button variant="primary" onClick={() => setStep(4)}>
            Đến bước xác nhận & Ký tên
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={job.status === JobStatus.COMPLETED}
            onClick={handleCompleteJob}
          >
            {job.status === JobStatus.COMPLETED ? 'Đã hoàn tất dịch vụ' : 'Ký nhận & Hoàn tất Job'}
          </Button>
        )
      }
    >
      <Stack gap="md">
        {step === 1 && (
          <Box surface="default" border radius="md" padding="var(--space-4)">
            <Stack gap="sm">
              <Text weight="medium">Địa chỉ lấy đồ:</Text>
              <Text variant="secondary">{job.booking?.pickupAddress || 'KTX Khu A, ĐHQG TP.HCM'}</Text>
              <Text variant="caption">Tọa độ GPS sẽ được tự động ghi nhận kèm theo mốc thời gian check-in.</Text>
            </Stack>
          </Box>
        )}

        {(step === 2 || step === 3) && (
          <Box surface="default" border radius="md" padding="var(--space-4)">
            <Stack gap="md">
              <Text weight="semibold">
                Danh sách đồ đạc ({step === 2 ? 'Lấy đồ' : 'Bàn giao'})
              </Text>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {(job.items || []).map((item) => {
                  const checkpoint = step === 2 ? InspectionCheckpoint.PICKUP : InspectionCheckpoint.DELIVERY;
                  const currentInsp = (item.inspections || []).find((i) => i.checkpoint === checkpoint);

                  return (
                    <Box
                      key={item.id}
                      surface="subtle"
                      border
                      radius="sm"
                      padding="var(--space-3)"
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                        <div>
                          <Text weight="medium">{item.name}</Text>
                          <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--color-text-secondary)' }}>
                            Số lượng: {item.quantity} | Tình trạng: {currentInsp?.condition || 'Chưa kiểm tra'}
                          </div>
                        </div>

                        <Inline gap="xs">
                          <Button
                            size="small"
                            variant={currentInsp?.condition === ItemCondition.GOOD ? 'primary' : 'default'}
                            onClick={() => handleUpdateInspection(item.id, checkpoint, ItemCondition.GOOD)}
                          >
                            Tốt
                          </Button>
                          <Button
                            size="small"
                            variant={currentInsp?.condition === ItemCondition.MINOR_DAMAGE ? 'primary' : 'default'}
                            onClick={() => handleUpdateInspection(item.id, checkpoint, ItemCondition.MINOR_DAMAGE)}
                          >
                            Trầy xước
                          </Button>
                          <Button
                            size="small"
                            variant={currentInsp?.condition === ItemCondition.DAMAGED ? 'danger' : 'default'}
                            onClick={() => handleUpdateInspection(item.id, checkpoint, ItemCondition.DAMAGED)}
                          >
                            Hư hại
                          </Button>
                        </Inline>
                      </div>
                    </Box>
                  );
                })}
              </div>

              {step === 2 && (
                <form onSubmit={handleAddItem} style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  <Input
                    placeholder="Thêm đồ phát sinh (VD: Quạt trần, giá sách)..."
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                  />
                  <Button variant="default" htmlType="submit">
                    Thêm đồ
                  </Button>
                </form>
              )}
            </Stack>
          </Box>
        )}

        {step === 4 && (
          <Box surface="default" border radius="md" padding="var(--space-5)">
            <Stack gap="md">
              <Text weight="semibold">Xác nhận của sinh viên / người nhận</Text>

              <FormField label="Họ tên người ký xác nhận" required>
                <Input
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="Nhập họ và tên..."
                />
              </FormField>

              <div>
                <Text variant="caption" weight="medium" style={{ display: 'block', marginBottom: 'var(--space-1)' }}>
                  Khu vực chữ ký điện tử:
                </Text>
                <div
                  style={{
                    height: 120,
                    border: '1px dashed var(--color-border-strong)',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--color-surface-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text variant="muted">Khu vực ký tay cảm ứng trên màn hình thiết bị</Text>
                </div>
              </div>

              {job.status === JobStatus.COMPLETED && (
                <Box surface="subtle" border radius="sm" padding="var(--space-3)">
                  <Text variant="success" weight="medium">
                    Công việc chuyển trọ này đã được ghi nhận hoàn tất an toàn trên thiết bị.
                  </Text>
                </Box>
              )}
            </Stack>
          </Box>
        )}
      </Stack>
    </FieldShell>
  );
};
