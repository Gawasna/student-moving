import React from 'react';
import { Tag } from 'antd';
import { FileText, MapPin, Package } from 'lucide-react';
import {
  BookingCompleteness,
  ChatRefType,
  type ChatContextCardSnapshot,
} from '@student-moving/shared';
import { Button, StatusBadge } from '@/design-system';

interface BookingJobContextCardProps {
  snapshot: ChatContextCardSnapshot;
  onOpenBookingDocument?: (bookingId: string) => void;
}

export const BookingJobContextCard: React.FC<BookingJobContextCardProps> = ({
  snapshot,
  onOpenBookingDocument,
}) => {
  const isBooking = snapshot.refType === ChatRefType.BOOKING;
  const price = snapshot.finalPrice ?? snapshot.estimatedPrice;

  return (
    <div
      style={{
        marginTop: 6,
        padding: '8px 10px',
        borderRadius: 8,
        border: '1px solid var(--ds-color-border)',
        backgroundColor: 'var(--ds-color-bg-canvas)',
        color: 'var(--ds-color-text)',
        fontSize: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
          <Package size={14} />
          {isBooking ? 'Đơn đặt chỗ' : 'Công việc'} #{snapshot.refId.slice(0, 8)}
        </span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          {isBooking && snapshot.completeness && (
            <StatusBadge
              status={
                snapshot.completeness === BookingCompleteness.COMPLETE ? 'ACTIVE' : 'PENDING_SYNC'
              }
              label={
                snapshot.completeness === BookingCompleteness.COMPLETE
                  ? 'Đầy đủ'
                  : 'Chưa đầy đủ'
              }
            />
          )}
          <StatusBadge status={snapshot.status} />
        </div>
      </div>

      {(snapshot.pickupAddress || snapshot.dropoffAddress) && (
        <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 2, color: 'var(--ds-color-text-secondary)' }}>
          {snapshot.pickupAddress && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MapPin size={12} /> Từ: {snapshot.pickupAddress}
            </span>
          )}
          {snapshot.dropoffAddress && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MapPin size={12} /> Đến: {snapshot.dropoffAddress}
            </span>
          )}
        </div>
      )}

      {typeof price === 'number' && (
        <div style={{ marginTop: 6 }}>
          <Tag color="blue" style={{ margin: 0 }}>
            {price.toLocaleString('vi-VN')} đ
          </Tag>
        </div>
      )}

      {isBooking && onOpenBookingDocument && (
        <div style={{ marginTop: 8 }}>
          <Button
            variant="secondary"
            size="small"
            htmlType="button"
            onClick={() => onOpenBookingDocument(snapshot.refId)}
            icon={<FileText size={13} aria-hidden="true" />}
          >
            Mở tờ đơn
          </Button>
        </div>
      )}
    </div>
  );
};
