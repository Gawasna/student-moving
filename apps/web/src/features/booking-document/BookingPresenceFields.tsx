import React from 'react';
import { Select, Switch } from 'antd';
import { EndpointContact, EndpointPresence } from '@student-moving/shared';
import { FormField, Inline, Stack, Text } from '@/design-system';
import { Input } from '@/design-system';

export interface BookingPresenceState {
  pickupPresence: EndpointPresence;
  dropoffPresence: EndpointPresence;
  pickupContact: EndpointContact | null;
  dropoffContact: EndpointContact | null;
  rideAlong: boolean;
}

export interface BookingPresenceFieldsProps extends BookingPresenceState {
  onChange: (next: BookingPresenceState) => void;
  disabled?: boolean;
  errors?: {
    pickupContact?: string;
    dropoffContact?: string;
  };
}

const PRESENCE_OPTIONS = [
  { value: EndpointPresence.CUSTOMER, label: 'Chính chủ có mặt' },
  { value: EndpointPresence.REPRESENTATIVE, label: 'Người đại diện / nhận hộ' },
  { value: EndpointPresence.UNATTENDED, label: 'Không tiếp xúc (vắng mặt)' },
];

export const BookingPresenceFields: React.FC<BookingPresenceFieldsProps> = ({
  pickupPresence,
  dropoffPresence,
  pickupContact,
  dropoffContact,
  rideAlong,
  onChange,
  disabled = false,
  errors,
}) => {
  const emit = (patch: Partial<BookingPresenceState>) => {
    onChange({
      pickupPresence,
      dropoffPresence,
      pickupContact,
      dropoffContact,
      rideAlong,
      ...patch,
    });
  };

  const renderRepresentativeInputs = (
    endpoint: 'pickup' | 'dropoff',
    contact: EndpointContact | null,
    error?: string
  ) => {
    const labelPrefix = endpoint === 'pickup' ? 'điểm lấy' : 'điểm giao';
    const current = contact ?? { name: '', phone: '' };
    const updateContact = (field: 'name' | 'phone', val: string) => {
      const nextContact = { ...current, [field]: val };
      if (endpoint === 'pickup') {
        emit({ pickupContact: nextContact });
      } else {
        emit({ dropoffContact: nextContact });
      }
    };

    return (
      <FormField
        label={`Thông tin người đại diện tại ${labelPrefix}`}
        error={error}
        required
      >
        <Stack gap="xs">
          <Input
            disabled={disabled}
            value={current.name}
            onChange={(e) => updateContact('name', e.target.value)}
            placeholder="Họ tên người đại diện ký nhận"
          />
          <Input
            type="tel"
            inputMode="tel"
            disabled={disabled}
            value={current.phone}
            onChange={(e) => updateContact('phone', e.target.value)}
            placeholder="Số điện thoại người đại diện (9-15 chữ số)"
          />
        </Stack>
      </FormField>
    );
  };

  return (
    <Stack gap="sm">
      <FormField label="Hiện diện tại điểm lấy (Pickup)">
        <Select
          disabled={disabled}
          value={pickupPresence}
          options={PRESENCE_OPTIONS}
          onChange={(val) =>
            emit({
              pickupPresence: val,
              pickupContact: val === EndpointPresence.REPRESENTATIVE ? pickupContact ?? { name: '', phone: '' } : null,
            })
          }
          style={{ width: '100%' }}
        />
      </FormField>

      {pickupPresence === EndpointPresence.REPRESENTATIVE &&
        renderRepresentativeInputs('pickup', pickupContact, errors?.pickupContact)}

      <FormField label="Hiện diện tại điểm giao (Dropoff)">
        <Select
          disabled={disabled}
          value={dropoffPresence}
          options={PRESENCE_OPTIONS}
          onChange={(val) =>
            emit({
              dropoffPresence: val,
              dropoffContact: val === EndpointPresence.REPRESENTATIVE ? dropoffContact ?? { name: '', phone: '' } : null,
            })
          }
          style={{ width: '100%' }}
        />
      </FormField>

      {dropoffPresence === EndpointPresence.REPRESENTATIVE &&
        renderRepresentativeInputs('dropoff', dropoffContact, errors?.dropoffContact)}

      <Inline justify="space-between" align="center">
        <div>
          <Text weight="medium">Khách đi cùng xe (Ride-along)</Text>
          <Text variant="secondary" style={{ display: 'block', fontSize: 12 }}>
            Khách ngồi cabin xe cùng tài xế tới điểm giao.
          </Text>
        </div>
        <Switch
          disabled={disabled}
          checked={rideAlong}
          onChange={(checked) => emit({ rideAlong: checked })}
          aria-label="Khách đi cùng xe"
        />
      </Inline>
    </Stack>
  );
};
