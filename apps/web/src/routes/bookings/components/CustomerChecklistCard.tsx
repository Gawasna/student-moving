import React, { useEffect, useMemo, useState } from 'react';
import { Tag } from 'antd';
import { Camera, ClipboardList, PackageCheck } from 'lucide-react';
import {
  CustomerBookingChecklistDto,
  InspectionCheckpoint,
  ItemCondition,
  ItemReconciliationStatus,
  ItemSource,
} from '@student-moving/shared';
import { Heading, Inline, Stack, StatusBadge, Text } from '@/design-system';
import { authFetch } from '@/services/http';
import styles from '../BookingsPage.module.css';

export interface CustomerChecklistCardProps {
  checklist: CustomerBookingChecklistDto;
}

const CONDITION_LABEL: Record<ItemCondition, string> = {
  [ItemCondition.GOOD]: 'Tốt',
  [ItemCondition.MINOR_DAMAGE]: 'Trầy xước nhẹ',
  [ItemCondition.DAMAGED]: 'Hư hại',
  [ItemCondition.UNKNOWN]: 'Chưa rõ',
};

function encodeStoragePath(storageKey: string): string {
  return storageKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export const CustomerChecklistCard: React.FC<CustomerChecklistCardProps> = ({ checklist }) => {
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});

  const staffNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const st of checklist.assignedStaffList || []) {
      map[st.id] = st.displayName;
    }
    return map;
  }, [checklist.assignedStaffList]);

  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    const loadImages = async () => {
      const nextMap: Record<string, string> = {};
      for (const ev of checklist.evidences) {
        if (!ev.storageKey) continue;
        try {
          const res = await authFetch(`/api/files/${encodeStoragePath(ev.storageKey)}`, {
            actor: 'customer',
          });
          if (!res.ok) continue;
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          nextMap[ev.id] = url;
        } catch {
          // Ignore individual image fetch failure
        }
      }
      if (active) {
        setImageUrls(nextMap);
      }
    };

    if (checklist.evidences.length > 0) {
      void loadImages();
    } else {
      setImageUrls({});
    }

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [checklist.evidences]);

  const generalEvidences = useMemo(
    () => checklist.evidences.filter((ev) => !ev.itemId),
    [checklist.evidences]
  );

  if (checklist.items.length === 0 && checklist.evidences.length === 0) {
    return null;
  }

  return (
    <div className={styles.sectionCard}>
      <Stack gap="md">
        <Inline justify="space-between" align="center">
          <Inline gap="xs" align="center">
            <ClipboardList size={18} className={styles.pinIconPrimary} aria-hidden="true" />
            <Heading level={3} className={styles.cardTitle}>
              Danh sách đồ đạc &amp; Ảnh đối soát
            </Heading>
          </Inline>
          <Text variant="secondary" className={styles.smallText}>
            {checklist.items.length} món · {checklist.evidences.length} ảnh
          </Text>
        </Inline>

        {checklist.items.length > 0 && (
          <Stack gap="sm">
            {checklist.items.map((item) => {
              const pickup = item.inspections?.find(
                (i) => i.checkpoint === InspectionCheckpoint.PICKUP
              );
              const delivery = item.inspections?.find(
                (i) => i.checkpoint === InspectionCheckpoint.DELIVERY
              );
              const itemEvidences = checklist.evidences.filter((ev) => ev.itemId === item.id);
              const creatorName = item.createdByStaffId
                ? staffNameMap[item.createdByStaffId]
                : undefined;

              return (
                <div
                  key={item.id}
                  style={{
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid var(--ds-color-border-subtle, #e5e7eb)',
                    background: 'var(--ds-color-bg-subtle, #f9fafb)',
                  }}
                >
                  <Stack gap="xs">
                    <Inline justify="space-between" align="center">
                      <Inline gap="xs" align="center">
                        <PackageCheck size={15} className={styles.metaIcon} aria-hidden="true" />
                        <Text weight="semibold">
                          {item.quantity}x {item.name}
                          {item.weightKg != null ? ` (~${item.weightKg} kg)` : ''}
                        </Text>
                        {item.source === ItemSource.BOOKING ? (
                          <Tag color="blue">Khách khai ({item.declaredQuantity ?? item.quantity})</Tag>
                        ) : (
                          <Tag color="purple">Phát sinh</Tag>
                        )}
                        {item.reconciliationStatus === ItemReconciliationStatus.MISSING && (
                          <Tag color="red">Thiếu / Không có</Tag>
                        )}
                        {item.reconciliationStatus === ItemReconciliationStatus.ADJUSTED && (
                          <Tag color="orange">Đã chỉnh SL</Tag>
                        )}
                      </Inline>
                      {creatorName && (
                        <Text variant="secondary" className={styles.smallText}>
                          Nhân viên: {creatorName}
                        </Text>
                      )}
                    </Inline>

                    <Inline gap="sm" wrap>
                      {pickup && (
                        <Inline gap="xs" align="center">
                          <Text variant="secondary" className={styles.smallText}>
                            Lúc lấy:
                          </Text>
                          <StatusBadge
                            status={
                              pickup.condition === ItemCondition.DAMAGED
                                ? 'CONFLICT'
                                : pickup.condition === ItemCondition.MINOR_DAMAGE
                                  ? 'AT_RISK'
                                  : 'COMPLETED'
                            }
                            label={CONDITION_LABEL[pickup.condition]}
                          />
                        </Inline>
                      )}
                      {delivery && (
                        <Inline gap="xs" align="center">
                          <Text variant="secondary" className={styles.smallText}>
                            Lúc giao:
                          </Text>
                          <StatusBadge
                            status={
                              delivery.condition === ItemCondition.DAMAGED
                                ? 'CONFLICT'
                                : delivery.condition === ItemCondition.MINOR_DAMAGE
                                  ? 'AT_RISK'
                                  : 'COMPLETED'
                            }
                            label={CONDITION_LABEL[delivery.condition]}
                          />
                        </Inline>
                      )}
                    </Inline>

                    {(pickup?.note || delivery?.note) && (
                      <Text variant="secondary" className={styles.smallText}>
                        Ghi chú: {delivery?.note || pickup?.note}
                      </Text>
                    )}

                    {itemEvidences.length > 0 && (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
                          gap: 8,
                          marginTop: 4,
                        }}
                      >
                        {itemEvidences.map((ev) => {
                          const src = imageUrls[ev.id];
                          const capturer = ev.capturedByStaffId
                            ? staffNameMap[ev.capturedByStaffId]
                            : undefined;
                          return (
                            <div key={ev.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              {src ? (
                                <img
                                  src={src}
                                  alt={`Ảnh ${item.name}`}
                                  style={{
                                    width: '100%',
                                    height: 84,
                                    objectFit: 'cover',
                                    borderRadius: 6,
                                    border: '1px solid var(--ds-color-border-subtle, #e5e7eb)',
                                  }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: '100%',
                                    height: 84,
                                    borderRadius: 6,
                                    background: '#e5e7eb',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Camera size={16} aria-hidden="true" />
                                </div>
                              )}
                              {capturer && (
                                <Text variant="caption" style={{ fontSize: 11 }}>
                                  Chụp: {capturer}
                                </Text>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Stack>
                </div>
              );
            })}
          </Stack>
        )}

        {generalEvidences.length > 0 && (
          <Stack gap="xs">
            <Text variant="secondary" weight="semibold" className={styles.smallText}>
              Ảnh tổng quan hiện trường ({generalEvidences.length} ảnh)
            </Text>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
                gap: 8,
              }}
            >
              {generalEvidences.map((ev) => {
                const src = imageUrls[ev.id];
                const capturer = ev.capturedByStaffId
                  ? staffNameMap[ev.capturedByStaffId]
                  : undefined;
                return (
                  <div key={ev.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {src ? (
                      <img
                        src={src}
                        alt="Ảnh hiện trường"
                        style={{
                          width: '100%',
                          height: 84,
                          objectFit: 'cover',
                          borderRadius: 6,
                          border: '1px solid var(--ds-color-border-subtle, #e5e7eb)',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: 84,
                          borderRadius: 6,
                          background: '#e5e7eb',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Camera size={16} aria-hidden="true" />
                      </div>
                    )}
                    {capturer && (
                      <Text variant="caption" style={{ fontSize: 11 }}>
                        Chụp: {capturer}
                      </Text>
                    )}
                  </div>
                );
              })}
            </div>
          </Stack>
        )}
      </Stack>
    </div>
  );
};
