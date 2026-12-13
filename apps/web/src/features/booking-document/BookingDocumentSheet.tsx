import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Alert, Drawer } from 'antd';
import {
  BookingActorRole,
  BookingCompleteness,
  BookingModel,
  BookingStatus,
  EconomyBulkyItemInput,
  EconomyVehicleTier,
  EndpointPresence,
  GeoPoint,
  isLikelyOutsideDaNangAddress,
} from '@student-moving/shared';
import {
  Button,
  FormField,
  Inline,
  Input,
  LoadingState,
  Select,
  StatusBadge,
  Text,
} from '@/design-system';
import { CheckCircle2, FileText, MapPin, Minus, Plus, Save } from 'lucide-react';
import { bookingService } from '../../services/booking.service';
import { BookingPresenceFields, BookingPresenceState } from './BookingPresenceFields';
import { isLeadTimeValid } from '../customer/utils/bookingFormHelpers';
import {
  BULKY_ITEM_OPTIONS,
  getBulkyItemQuantity,
  normalizeAccessPayload,
  toDatetimeLocalValue,
  updateBulkyItemQuantity,
  VEHICLE_TIER_OPTIONS,
} from './bookingDocumentHelpers';
import { EconomyQuoteSummaryCard } from './EconomyQuoteSummaryCard';
import styles from './BookingDocumentSheet.module.css';

const BookingRouteMap = lazy(() =>
  import('../../components/map/BookingRouteMap').then((m) => ({
    default: m.BookingRouteMap,
  })),
);

export interface BookingDocumentSheetProps {
  open: boolean;
  actorRole: 'customer' | 'coordinator';
  bookingId?: string | null;
  customerId?: string | null;
  roomId?: string | null;
  onClose: () => void;
  onSaved?: (booking: BookingModel) => void;
  onUnauthorized?: () => void;
}

export const BookingDocumentSheet: React.FC<BookingDocumentSheetProps> = ({
  open,
  actorRole,
  bookingId,
  customerId,
  roomId,
  onClose,
  onSaved,
  onUnauthorized,
}) => {
  const isCreateMode = !bookingId;
  const serviceActor: 'customer' | 'staff' = actorRole === 'coordinator' ? 'staff' : 'customer';

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingModel | null>(null);

  // Gate Đà Nẵng khi tạo mới hộ khách
  const [inDaNang, setInDaNang] = useState<boolean>(true);

  // Must-have fields
  const [vehicleTier, setVehicleTier] = useState<EconomyVehicleTier>('VAN_500');
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState<GeoPoint | null>(null);
  const [dropoffCoords, setDropoffCoords] = useState<GeoPoint | null>(null);
  const [preferredTime, setPreferredTime] = useState(() => toDatetimeLocalValue());

  // Supplementary fields
  const [pickupFloors, setPickupFloors] = useState('');
  const [pickupElevator, setPickupElevator] = useState<'yes' | 'no'>('no');
  const [pickupAlleyMeters, setPickupAlleyMeters] = useState('');
  const [dropoffFloors, setDropoffFloors] = useState('');
  const [dropoffElevator, setDropoffElevator] = useState<'yes' | 'no'>('no');
  const [dropoffAlleyMeters, setDropoffAlleyMeters] = useState('');
  const [laborHelperCount, setLaborHelperCount] = useState(0);
  const [bulkyItems, setBulkyItems] = useState<EconomyBulkyItemInput[]>([]);
  const [contactPhone, setContactPhone] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [presenceState, setPresenceState] = useState<BookingPresenceState>({
    pickupPresence: EndpointPresence.CUSTOMER,
    dropoffPresence: EndpointPresence.CUSTOMER,
    pickupContact: null,
    dropoffContact: null,
    rideAlong: false,
  });
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);

  const buildSnapshot = (vals: {
    vehicleTier: EconomyVehicleTier;
    pickupAddress: string;
    dropoffAddress: string;
    pickupCoords: GeoPoint | null;
    dropoffCoords: GeoPoint | null;
    preferredTime: string;
    pickupFloors: string;
    pickupElevator: 'yes' | 'no';
    pickupAlleyMeters: string;
    dropoffFloors: string;
    dropoffElevator: 'yes' | 'no';
    dropoffAlleyMeters: string;
    laborHelperCount: number;
    bulkyItems: EconomyBulkyItemInput[];
    contactPhone: string;
    customerNote: string;
  }) =>
    JSON.stringify({
      ...vals,
      pickupAddress: vals.pickupAddress.trim(),
      dropoffAddress: vals.dropoffAddress.trim(),
      contactPhone: vals.contactPhone.trim(),
      customerNote: vals.customerNote.trim(),
      bulkyItems: [...vals.bulkyItems].sort((a, b) => a.type.localeCompare(b.type)),
    });

  const hydrateFromBooking = (b: BookingModel) => {
    setBooking(b);
    setInDaNang(true);
    setVehicleTier(b.vehicleTier ?? 'VAN_500');
    setPickupAddress(b.pickupAddress);
    setDropoffAddress(b.dropoffAddress);
    setPickupCoords(
      b.pickupLat != null && b.pickupLng != null
        ? { latitude: b.pickupLat, longitude: b.pickupLng }
        : null,
    );
    setDropoffCoords(
      b.dropoffLat != null && b.dropoffLng != null
        ? { latitude: b.dropoffLat, longitude: b.dropoffLng }
        : null,
    );
    setPreferredTime(toDatetimeLocalValue(b.preferredTime));
    setPickupFloors(
      b.pickupAccess?.stairFloors != null ? String(b.pickupAccess.stairFloors) : '',
    );
    setPickupElevator(b.pickupAccess?.hasElevator ? 'yes' : 'no');
    setPickupAlleyMeters(
      b.pickupAccess?.alleyDistanceMeters != null
        ? String(b.pickupAccess.alleyDistanceMeters)
        : '',
    );
    setDropoffFloors(
      b.dropoffAccess?.stairFloors != null ? String(b.dropoffAccess.stairFloors) : '',
    );
    setDropoffElevator(b.dropoffAccess?.hasElevator ? 'yes' : 'no');
    setDropoffAlleyMeters(
      b.dropoffAccess?.alleyDistanceMeters != null
        ? String(b.dropoffAccess.alleyDistanceMeters)
        : '',
    );
    setLaborHelperCount(b.laborHelperCount ?? 0);
    setBulkyItems(Array.isArray(b.bulkyItems) ? b.bulkyItems : []);
    setContactPhone(b.contactPhone || b.customer?.phone || '');
    setCustomerNote(b.customerNote || '');
    setPresenceState({
      pickupPresence: b.pickupPresence ?? EndpointPresence.CUSTOMER,
      dropoffPresence: b.dropoffPresence ?? EndpointPresence.CUSTOMER,
      pickupContact: b.pickupContact ?? null,
      dropoffContact: b.dropoffContact ?? null,
      rideAlong: Boolean(b.rideAlong),
    });
    setInitialSnapshot(
      buildSnapshot({
        vehicleTier: b.vehicleTier ?? 'VAN_500',
        pickupAddress: b.pickupAddress,
        dropoffAddress: b.dropoffAddress,
        pickupCoords:
          b.pickupLat != null && b.pickupLng != null
            ? { latitude: b.pickupLat, longitude: b.pickupLng }
            : null,
        dropoffCoords:
          b.dropoffLat != null && b.dropoffLng != null
            ? { latitude: b.dropoffLat, longitude: b.dropoffLng }
            : null,
        preferredTime: toDatetimeLocalValue(b.preferredTime),
        pickupFloors: b.pickupAccess?.stairFloors != null ? String(b.pickupAccess.stairFloors) : '',
        pickupElevator: b.pickupAccess?.hasElevator ? 'yes' : 'no',
        pickupAlleyMeters:
          b.pickupAccess?.alleyDistanceMeters != null
            ? String(b.pickupAccess.alleyDistanceMeters)
            : '',
        dropoffFloors: b.dropoffAccess?.stairFloors != null ? String(b.dropoffAccess.stairFloors) : '',
        dropoffElevator: b.dropoffAccess?.hasElevator ? 'yes' : 'no',
        dropoffAlleyMeters:
          b.dropoffAccess?.alleyDistanceMeters != null
            ? String(b.dropoffAccess.alleyDistanceMeters)
            : '',
        laborHelperCount: b.laborHelperCount ?? 0,
        bulkyItems: Array.isArray(b.bulkyItems) ? b.bulkyItems : [],
        contactPhone: b.contactPhone || b.customer?.phone || '',
        customerNote: b.customerNote || '',
      }),
    );
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);

    if (isCreateMode) {
      setBooking(null);
      setInDaNang(true);
      setVehicleTier('VAN_500');
      setPickupAddress('');
      setDropoffAddress('');
      setPickupCoords(null);
      setDropoffCoords(null);
      setPreferredTime(toDatetimeLocalValue());
      setPickupFloors('');
      setPickupElevator('no');
      setPickupAlleyMeters('');
      setDropoffFloors('');
      setDropoffElevator('no');
      setDropoffAlleyMeters('');
      setLaborHelperCount(0);
      setBulkyItems([]);
      setContactPhone('');
      setCustomerNote('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    bookingService
      .getBookingForActor(bookingId!, serviceActor)
      .then((res) => {
        if (cancelled) return;
        if (res.error?.unauthorized) {
          onUnauthorized?.();
          return;
        }
        if (res.success && res.data) {
          hydrateFromBooking(res.data);
        } else {
          setErrorMsg(res.error?.message || 'Không thể tải thông tin tờ đơn.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, bookingId, serviceActor]);

  const isTerminal =
    booking?.status === BookingStatus.CANCELLED || booking?.status === BookingStatus.CONVERTED;

  const currentSnapshot = buildSnapshot({
    vehicleTier,
    pickupAddress,
    dropoffAddress,
    pickupCoords,
    dropoffCoords,
    preferredTime,
    pickupFloors,
    pickupElevator,
    pickupAlleyMeters,
    dropoffFloors,
    dropoffElevator,
    dropoffAlleyMeters,
    laborHelperCount,
    bulkyItems,
    contactPhone,
    customerNote,
  });
  const isDirty = isCreateMode || initialSnapshot === null || currentSnapshot !== initialSnapshot;

  const canConfirmByMe =
    Boolean(booking) &&
    !isTerminal &&
    ((actorRole === 'customer' && booking?.status === BookingStatus.PENDING_CUSTOMER_CONFIRM) ||
      (actorRole === 'coordinator' && booking?.status === BookingStatus.CREATED));

  const selectedVehicle =
    VEHICLE_TIER_OPTIONS.find((v) => v.tier === vehicleTier) ?? VEHICLE_TIER_OPTIONS[1];

  const validateBeforeSave = (): string | null => {
    if (!inDaNang) {
      return 'Dịch vụ hiện chưa khả dụng ngoài phạm vi TP. Đà Nẵng.';
    }
    if (!pickupAddress.trim() && !pickupCoords) return 'Vui lòng nhập địa chỉ hoặc ghim điểm đón trên bản đồ.';
    if (pickupAddress.trim() && isLikelyOutsideDaNangAddress(pickupAddress)) {
      return 'Địa chỉ đón phải nằm trong TP. Đà Nẵng.';
    }
    if (!dropoffAddress.trim() && !dropoffCoords) return 'Vui lòng nhập địa chỉ hoặc ghim điểm giao trên bản đồ.';
    if (dropoffAddress.trim() && isLikelyOutsideDaNangAddress(dropoffAddress)) {
      return 'Địa chỉ giao phải nằm trong TP. Đà Nẵng.';
    }
    if (!isLeadTimeValid(preferredTime)) {
      return 'Thời gian hẹn phải trước thời điểm hiện tại tối thiểu 2 giờ.';
    }
    if (contactPhone.trim() && !/^[0-9+]{9,15}$/.test(contactPhone.trim())) {
      return 'Số điện thoại liên hệ phải từ 9 đến 15 chữ số.';
    }
    return null;
  };

  const handleSave = async () => {
    const validationErr = validateBeforeSave();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    const pickupAccess = normalizeAccessPayload(
      pickupFloors,
      pickupElevator === 'yes',
      pickupAlleyMeters,
    );
    const dropoffAccess = normalizeAccessPayload(
      dropoffFloors,
      dropoffElevator === 'yes',
      dropoffAlleyMeters,
    );

    const resolvedPickupAddress =
      pickupAddress.trim() ||
      (pickupCoords
        ? `Vị trí đã ghim trên bản đồ (${pickupCoords.latitude.toFixed(5)}, ${pickupCoords.longitude.toFixed(5)})`
        : '');
    const resolvedDropoffAddress =
      dropoffAddress.trim() ||
      (dropoffCoords
        ? `Vị trí đã ghim trên bản đồ (${dropoffCoords.latitude.toFixed(5)}, ${dropoffCoords.longitude.toFixed(5)})`
        : '');

    try {
      if (isCreateMode) {
        const res = await bookingService.createBooking(
          {
            customerId: customerId || undefined,
            roomId: roomId || undefined,
            pickupAddress: resolvedPickupAddress,
            dropoffAddress: resolvedDropoffAddress,
            pickupLat: pickupCoords?.latitude ?? null,
            pickupLng: pickupCoords?.longitude ?? null,
            dropoffLat: dropoffCoords?.latitude ?? null,
            dropoffLng: dropoffCoords?.longitude ?? null,
            estimatedVolume: selectedVehicle.defaultVolume,
            packageId: selectedVehicle.packageId,
            vehicleTier,
            preferredTime: new Date(preferredTime).toISOString(),
            contactPhone: contactPhone.trim() || undefined,
            pickupPresence: presenceState.pickupPresence,
            dropoffPresence: presenceState.dropoffPresence,
            pickupContact:
              presenceState.pickupPresence === EndpointPresence.REPRESENTATIVE
                ? presenceState.pickupContact
                : null,
            dropoffContact:
              presenceState.dropoffPresence === EndpointPresence.REPRESENTATIVE
                ? presenceState.dropoffContact
                : null,
            rideAlong: presenceState.rideAlong,
            customerNote: customerNote.trim() || undefined,
            laborHelperCount,
            bulkyItems,
            pickupAccess,
            dropoffAccess,
            serviceAreaConfirmed: true,
          },
          serviceActor,
        );

        if (res.error?.unauthorized) {
          onUnauthorized?.();
          return;
        }
        if (res.success && res.data) {
          hydrateFromBooking(res.data);
          onSaved?.(res.data);
          onClose();
        } else {
          setErrorMsg(res.error?.message || 'Không thể tạo tờ đơn.');
        }
        return;
      }

      const res = await bookingService.updateBookingDocument(
        bookingId!,
        {
          pickupAddress: resolvedPickupAddress,
          dropoffAddress: resolvedDropoffAddress,
          pickupLat: pickupCoords?.latitude ?? null,
          pickupLng: pickupCoords?.longitude ?? null,
          dropoffLat: dropoffCoords?.latitude ?? null,
          dropoffLng: dropoffCoords?.longitude ?? null,
          estimatedVolume: booking?.estimatedVolume ?? selectedVehicle.defaultVolume,
          packageId: selectedVehicle.packageId,
          vehicleTier,
          preferredTime: new Date(preferredTime).toISOString(),
          contactPhone: contactPhone.trim() || null,
          pickupPresence: presenceState.pickupPresence,
          dropoffPresence: presenceState.dropoffPresence,
          pickupContact:
            presenceState.pickupPresence === EndpointPresence.REPRESENTATIVE
              ? presenceState.pickupContact
              : null,
          dropoffContact:
            presenceState.dropoffPresence === EndpointPresence.REPRESENTATIVE
              ? presenceState.dropoffContact
              : null,
          rideAlong: presenceState.rideAlong,
          customerNote: customerNote.trim() || null,
          laborHelperCount,
          bulkyItems,
          pickupAccess,
          dropoffAccess,
          roomId: roomId || undefined,
        },
        serviceActor,
      );

      if (res.error?.unauthorized) {
        onUnauthorized?.();
        return;
      }
      if (res.success && res.data) {
        hydrateFromBooking(res.data);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('booking:updated', { detail: { bookingId: res.data.id } }));
        }
        onSaved?.(res.data);
      } else {
        setErrorMsg(res.error?.message || 'Không thể lưu cập nhật tờ đơn.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async () => {
    if (!booking) return;
    setErrorMsg(null);
    setConfirming(true);
    try {
      const res = await bookingService.confirmBookingDocument(
        booking.id,
        roomId || undefined,
        serviceActor,
      );
      if (res.error?.unauthorized) {
        onUnauthorized?.();
        return;
      }
      if (res.success && res.data) {
        hydrateFromBooking(res.data);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('booking:updated', { detail: { bookingId: res.data.id } }));
        }
        onSaved?.(res.data);
      } else {
        setErrorMsg(res.error?.message || 'Không thể xác nhận đơn.');
      }
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="min(100vw, 560px)"
      title={
        <Inline gap="xs" align="center">
          <FileText size={18} aria-hidden="true" />
          <span>
            {isCreateMode
              ? 'Tạo tờ đơn tư vấn cho khách'
              : `Tờ đơn #${bookingId?.slice(0, 8)}`}
          </span>
        </Inline>
      }
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" htmlType="button" onClick={onClose} className={styles.footerActionBtn}>
            Đóng
          </Button>
          {!isTerminal && inDaNang && (
            <Button
              variant="primary"
              htmlType="button"
              disabled={!isCreateMode && !isDirty}
              loading={submitting}
              onClick={handleSave}
              icon={<Save size={15} aria-hidden="true" />}
              className={styles.footerActionBtn}
            >
              {isCreateMode
                ? 'Gửi tờ đơn cho khách'
                : actorRole === 'coordinator'
                  ? 'Lưu & Gửi khách duyệt'
                  : 'Lưu thay đổi'}
            </Button>
          )}
          {canConfirmByMe && (
            <Button
              variant="accent"
              htmlType="button"
              loading={confirming}
              onClick={handleConfirm}
              icon={<CheckCircle2 size={15} aria-hidden="true" />}
              className={styles.footerActionBtn}
            >
              Xác nhận chốt đơn
            </Button>
          )}
        </div>
      }
    >
      {loading ? (
        <LoadingState type="skeleton" rows={6} />
      ) : (
        <div className={styles.drawerBody}>
          {errorMsg && <Alert type="error" showIcon message={errorMsg} />}

          {booking && (
            <div className={styles.statusStrip}>
              <Inline gap="xs" align="center" wrap>
                <StatusBadge status={booking.status} />
                <StatusBadge
                  status={
                    booking.completeness === BookingCompleteness.COMPLETE ? 'ACTIVE' : 'PENDING_SYNC'
                  }
                  label={
                    booking.completeness === BookingCompleteness.COMPLETE
                      ? 'Đầy đủ thông tin'
                      : 'Chưa đầy đủ bổ sung'
                  }
                />
              </Inline>
              <Text variant="caption" color="secondary">
                Sửa gần nhất:{' '}
                {booking.lastEditedByRole === BookingActorRole.COORDINATOR
                  ? 'Điều phối viên'
                  : 'Khách hàng'}
              </Text>
            </div>
          )}

          {isCreateMode && (
            <div className={styles.sectionBlock}>
              <Text weight="semibold" variant="body-sm">
                Phạm vi phục vụ (TP. Đà Nẵng)
              </Text>
              <Inline gap="sm" wrap>
                <Button
                  variant={inDaNang ? 'accent' : 'secondary'}
                  size="small"
                  htmlType="button"
                  onClick={() => setInDaNang(true)}
                >
                  Trong TP. Đà Nẵng
                </Button>
                <Button
                  variant={!inDaNang ? 'danger' : 'secondary'}
                  size="small"
                  htmlType="button"
                  onClick={() => setInDaNang(false)}
                >
                  Ngoài TP. Đà Nẵng
                </Button>
              </Inline>
              {!inDaNang && (
                <div className={styles.gateAlert}>
                  Dịch vụ hiện chỉ phục vụ trong phạm vi TP. Đà Nẵng. Không thể tạo đơn ngoài khu vực này.
                </div>
              )}
            </div>
          )}

          {inDaNang && (
            <>
              {/* 1. Xe & Thông tin bắt buộc */}
              <div className={styles.sectionBlock}>
                <div className={styles.sectionHeader}>
                  <Text weight="semibold" variant="body-sm">
                    1. Thông tin bắt buộc (Must-have)
                  </Text>
                </div>

                <div className={styles.vehicleGrid}>
                  {VEHICLE_TIER_OPTIONS.map((opt) => {
                    const selected = vehicleTier === opt.tier;
                    return (
                      <Button
                        key={opt.tier}
                        variant="ghost"
                        htmlType="button"
                        disabled={isTerminal}
                        onClick={() => setVehicleTier(opt.tier)}
                        className={`${styles.vehicleOption} ${selected ? styles.vehicleOptionSelected : ''}`}
                      >
                        <span className={styles.vehicleOptionTitle}>{opt.label}</span>
                        <span className={styles.vehicleOptionHint}>{opt.capacityHint}</span>
                      </Button>
                    );
                  })}
                </div>

                <FormField
                  label="Địa chỉ đón đồ"
                  required={!pickupCoords}
                  helperText={
                    pickupCoords
                      ? `Đã ghim tọa độ (${pickupCoords.latitude.toFixed(5)}, ${pickupCoords.longitude.toFixed(5)})`
                      : undefined
                  }
                >
                  <Input
                    value={pickupAddress}
                    disabled={isTerminal}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder="Số nhà, tên đường, phường/quận tại Đà Nẵng..."
                    className={styles.touchControl}
                  />
                </FormField>

                <FormField
                  label="Địa chỉ giao đồ"
                  required={!dropoffCoords}
                  helperText={
                    dropoffCoords
                      ? `Đã ghim tọa độ (${dropoffCoords.latitude.toFixed(5)}, ${dropoffCoords.longitude.toFixed(5)})`
                      : undefined
                  }
                >
                  <Input
                    value={dropoffAddress}
                    disabled={isTerminal}
                    onChange={(e) => setDropoffAddress(e.target.value)}
                    placeholder="Số nhà, tên đường, phường/quận tại Đà Nẵng..."
                    className={styles.touchControl}
                  />
                </FormField>

                <FormField label="Thời gian hẹn đón" required>
                  <Input
                    type="datetime-local"
                    disabled={isTerminal}
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className={styles.touchControl}
                  />
                </FormField>

                {!isTerminal && (
                  <Suspense fallback={<Text variant="caption">Đang tải bản đồ...</Text>}>
                    <BookingRouteMap
                      pickup={pickupCoords}
                      dropoff={dropoffCoords}
                      onChangePickup={(pt, label) => {
                        setPickupCoords(pt);
                        if (label) setPickupAddress(label);
                      }}
                      onChangeDropoff={(pt, label) => {
                        setDropoffCoords(pt);
                        if (label) setDropoffAddress(label);
                      }}
                    />
                  </Suspense>
                )}
              </div>

              {/* 2. Thông tin bổ sung */}
              <div className={styles.sectionBlock}>
                <div className={styles.sectionHeader}>
                  <Text weight="semibold" variant="body-sm">
                    2. Thông tin bổ sung (Có thể điền dần qua trao đổi)
                  </Text>
                </div>

                <Text variant="caption" color="secondary">
                  <MapPin size={12} aria-hidden="true" /> Điều kiện tiếp cận điểm đón
                </Text>
                <div className={styles.twoColGrid}>
                  <FormField label="Số tầng lầu (0 = trệt)">
                    <Input
                      inputMode="numeric"
                      disabled={isTerminal}
                      value={pickupFloors}
                      onChange={(e) => setPickupFloors(e.target.value)}
                      placeholder="VD: 0, 2, 3"
                      className={styles.touchControl}
                    />
                  </FormField>
                  <FormField label="Thang máy điểm đón">
                    <Select
                      value={pickupElevator}
                      disabled={isTerminal}
                      onChange={(val) => setPickupElevator(val as 'yes' | 'no')}
                      options={[
                        { value: 'no', label: 'Không (Thang bộ)' },
                        { value: 'yes', label: 'Có thang máy' },
                      ]}
                    />
                  </FormField>
                </div>
                <FormField label="Khoảng cách hẻm đi bộ (mét)">
                  <Input
                    inputMode="numeric"
                    disabled={isTerminal}
                    value={pickupAlleyMeters}
                    onChange={(e) => setPickupAlleyMeters(e.target.value)}
                    placeholder="VD: 0 nếu xe đỗ tận cửa, 30 nếu hẻm 30m"
                    className={styles.touchControl}
                  />
                </FormField>

                <Text variant="caption" color="secondary">
                  <MapPin size={12} aria-hidden="true" /> Điều kiện tiếp cận điểm giao
                </Text>
                <div className={styles.twoColGrid}>
                  <FormField label="Số tầng lầu (0 = trệt)">
                    <Input
                      inputMode="numeric"
                      disabled={isTerminal}
                      value={dropoffFloors}
                      onChange={(e) => setDropoffFloors(e.target.value)}
                      placeholder="VD: 0, 1, 4"
                      className={styles.touchControl}
                    />
                  </FormField>
                  <FormField label="Thang máy điểm giao">
                    <Select
                      value={dropoffElevator}
                      disabled={isTerminal}
                      onChange={(val) => setDropoffElevator(val as 'yes' | 'no')}
                      options={[
                        { value: 'no', label: 'Không (Thang bộ)' },
                        { value: 'yes', label: 'Có thang máy' },
                      ]}
                    />
                  </FormField>
                </div>
                <FormField label="Khoảng cách hẻm đi bộ (mét)">
                  <Input
                    inputMode="numeric"
                    disabled={isTerminal}
                    value={dropoffAlleyMeters}
                    onChange={(e) => setDropoffAlleyMeters(e.target.value)}
                    placeholder="VD: 0 nếu xe đỗ tận cửa"
                    className={styles.touchControl}
                  />
                </FormField>

                <div className={styles.bulkyRow}>
                  <Text variant="body-sm" weight="medium">
                    Nhân công bốc xếp hỗ trợ
                  </Text>
                  <div className={styles.stepperGroup}>
                    <Button
                      variant="secondary"
                      htmlType="button"
                      disabled={isTerminal || laborHelperCount <= 0}
                      onClick={() => setLaborHelperCount((c) => Math.max(0, c - 1))}
                      className={styles.stepperBtn}
                      aria-label="Giảm số nhân công"
                    >
                      <Minus size={15} aria-hidden="true" />
                    </Button>
                    <span className={styles.stepperValue}>{laborHelperCount}</span>
                    <Button
                      variant="secondary"
                      htmlType="button"
                      disabled={isTerminal || laborHelperCount >= 5}
                      onClick={() => setLaborHelperCount((c) => Math.min(5, c + 1))}
                      className={styles.stepperBtn}
                      aria-label="Tăng số nhân công"
                    >
                      <Plus size={15} aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <Text variant="caption" color="secondary">
                  Đồ cồng kềnh cần lưu ý
                </Text>
                <div className={styles.bulkyGrid}>
                  {BULKY_ITEM_OPTIONS.map((opt) => {
                    const qty = getBulkyItemQuantity(bulkyItems, opt.type);
                    return (
                      <div key={opt.type} className={styles.bulkyRow}>
                        <Text variant="caption" weight="medium">
                          {opt.label}
                        </Text>
                        <div className={styles.stepperGroup}>
                          <Button
                            variant="secondary"
                            htmlType="button"
                            disabled={isTerminal || qty <= 0}
                            onClick={() =>
                              setBulkyItems((prev) => updateBulkyItemQuantity(prev, opt.type, -1))
                            }
                            className={styles.stepperBtn}
                            aria-label={`Giảm ${opt.label}`}
                          >
                            <Minus size={14} aria-hidden="true" />
                          </Button>
                          <span className={styles.stepperValue}>{qty}</span>
                          <Button
                            variant="secondary"
                            htmlType="button"
                            disabled={isTerminal}
                            onClick={() =>
                              setBulkyItems((prev) => updateBulkyItemQuantity(prev, opt.type, 1))
                            }
                            className={styles.stepperBtn}
                            aria-label={`Tăng ${opt.label}`}
                          >
                            <Plus size={14} aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <FormField label="SĐT liên hệ khi giao/nhận">
                  <Input
                    type="tel"
                    inputMode="tel"
                    disabled={isTerminal}
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="VD: 0901234567"
                    className={styles.touchControl}
                  />
                </FormField>

                <FormField label="Ghi chú thêm">
                  <Input
                    disabled={isTerminal}
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Đồ dễ vỡ, khung giờ kẹt xe..."
                    className={styles.touchControl}
                  />
                </FormField>

                <BookingPresenceFields
                  {...presenceState}
                  disabled={isTerminal}
                  onChange={setPresenceState}
                />
              </div>

              {booking && (
                <EconomyQuoteSummaryCard
                  breakdown={booking.quoteBreakdown}
                  estimatedPrice={booking.estimatedPrice}
                  finalPrice={booking.finalPrice}
                  isPreliminary={booking.isPreliminaryQuote}
                />
              )}
            </>
          )}
        </div>
      )}
    </Drawer>
  );
};
