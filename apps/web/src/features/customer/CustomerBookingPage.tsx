import React, { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  PageShell,
  PageHeader,
  FormField,
  Input,
  Select,
  Button,
  Stack,
  Inline,
  Text,
  Heading,
  Box,
  OfflineBanner,
  ErrorSummary,
  ErrorSummaryItem,
  StatusBadge,
} from '@/design-system';
import {
  BookingModel,
  calculateEconomyQuote,
  CreateBookingRequest,
  EconomyBulkyItemInput,
  EconomyVehicleTier,
  EndpointPresence,
  GeoPoint,
  isLikelyOutsideDaNangAddress,
  RoutePreviewResponse,
} from '@student-moving/shared';
import { authService } from '../../services/auth.service';
import { bookingService } from '../../services/booking.service';
import {
  BookingPresenceFields,
  BookingPresenceState,
} from '../booking-document/BookingPresenceFields';
import { BookingSuccessCard } from './components/BookingSuccessCard';
import {
  isLeadTimeValid,
  mapServerBookingErrorField,
} from './utils/bookingFormHelpers';
import {
  BULKY_ITEM_OPTIONS,
  getBulkyItemQuantity,
  normalizeAccessPayload,
  toDatetimeLocalValue,
  updateBulkyItemQuantity,
  VEHICLE_TIER_OPTIONS,
} from '../booking-document/bookingDocumentHelpers';
import { EconomyQuoteSummaryCard } from '../booking-document/EconomyQuoteSummaryCard';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  MessageSquare,
  Minus,
  Plus,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import styles from './CustomerBookingPage.module.css';

const BookingRouteMap = lazy(() =>
  import('../../components/map/BookingRouteMap').then((m) => ({
    default: m.BookingRouteMap,
  })),
);

export interface CustomerBookingPageProps {
  isOffline: boolean;
  onNavigateBookings?: () => void;
  onNavigateLogin?: () => void;
  onUnauthorized?: () => void;
  onOpenChatWithBooking?: (booking: BookingModel) => void;
}

type WizardStep = 1 | 2 | 3 | 4;

const STEP_TITLES: Record<WizardStep, string> = {
  1: 'Kiểm tra khu vực phục vụ',
  2: 'Thông tin bắt buộc (Must-have)',
  3: 'Thông tin bổ sung (Tùy chọn)',
  4: 'Xem báo giá & Gửi đơn',
};

const FIELD_IDS = {
  pickupStreet: 'booking-pickup-street',
  dropoffStreet: 'booking-dropoff-street',
  preferredTime: 'booking-preferred-time',
  contactPhone: 'booking-phone',
} as const;

export const CustomerBookingPage: React.FC<CustomerBookingPageProps> = ({
  isOffline,
  onNavigateBookings,
  onNavigateLogin,
  onUnauthorized,
  onOpenChatWithBooking,
}) => {
  const customerSession = authService.getSession();

  const [step, setStep] = useState<WizardStep>(1);
  const [inDaNang, setInDaNang] = useState<boolean | null>(true);

  // Step 2: Must-have
  const [vehicleTier, setVehicleTier] = useState<EconomyVehicleTier>('VAN_500');
  const [pickupStreet, setPickupStreet] = useState('');
  const [dropoffStreet, setDropoffStreet] = useState('');
  const [pickupCoords, setPickupCoords] = useState<GeoPoint | null>(null);
  const [dropoffCoords, setDropoffCoords] = useState<GeoPoint | null>(null);
  const [routePreview, setRoutePreview] = useState<RoutePreviewResponse | null>(null);
  const [preferredTime, setPreferredTime] = useState(() => toDatetimeLocalValue());

  // Step 3: Supplementary (defaults to ground floor / direct truck access = 0)
  const [pickupFloors, setPickupFloors] = useState('0');
  const [pickupElevator, setPickupElevator] = useState<'yes' | 'no'>('no');
  const [pickupAlleyMeters, setPickupAlleyMeters] = useState('0');
  const [dropoffFloors, setDropoffFloors] = useState('0');
  const [dropoffElevator, setDropoffElevator] = useState<'yes' | 'no'>('no');
  const [dropoffAlleyMeters, setDropoffAlleyMeters] = useState('0');
  const [laborHelperCount, setLaborHelperCount] = useState(0);
  const [bulkyItems, setBulkyItems] = useState<EconomyBulkyItemInput[]>([]);
  const [contactPhone, setContactPhone] = useState(customerSession?.customer.phone || '');
  const [customerNote, setCustomerNote] = useState('');
  const [presenceState, setPresenceState] = useState<BookingPresenceState>({
    pickupPresence: EndpointPresence.CUSTOMER,
    dropoffPresence: EndpointPresence.CUSTOMER,
    pickupContact: null,
    dropoffContact: null,
    rideAlong: false,
  });

  // Submission & Errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdBooking, setCreatedBooking] = useState<BookingModel | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const selectedVehicle =
    VEHICLE_TIER_OPTIONS.find((v) => v.tier === vehicleTier) ?? VEHICLE_TIER_OPTIONS[1];

  const pickupAccessPayload = useMemo(
    () => normalizeAccessPayload(pickupFloors, pickupElevator === 'yes', pickupAlleyMeters),
    [pickupFloors, pickupElevator, pickupAlleyMeters],
  );
  const dropoffAccessPayload = useMemo(
    () => normalizeAccessPayload(dropoffFloors, dropoffElevator === 'yes', dropoffAlleyMeters),
    [dropoffFloors, dropoffElevator, dropoffAlleyMeters],
  );

  const isCompleteDetails = Boolean(
    pickupCoords && dropoffCoords && pickupAccessPayload && dropoffAccessPayload,
  );

  const clientEconomyPreview = useMemo(() => {
    if (!pickupCoords || !dropoffCoords || !routePreview) return null;
    return calculateEconomyQuote({
      vehicleTier,
      pickup: pickupCoords,
      dropoff: dropoffCoords,
      approachRouteKm: routePreview.quote.approachRouteDistanceKm,
      transitRouteKm: routePreview.quote.transitRouteDistanceKm,
      laborHelperCount,
      bulkyItems,
      pickupAccess: pickupAccessPayload,
      dropoffAccess: dropoffAccessPayload,
      isPreliminary: !isCompleteDetails,
    });
  }, [
    pickupCoords,
    dropoffCoords,
    routePreview,
    vehicleTier,
    laborHelperCount,
    bulkyItems,
    pickupAccessPayload,
    dropoffAccessPayload,
    isCompleteDetails,
  ]);

  const setFieldErrors = (next: Record<string, string>) => {
    setErrors(next);
    const items: ErrorSummaryItem[] = Object.entries(next)
      .filter(([k, msg]) => k !== 'form' && Boolean(msg))
      .map(([k, message]) => ({
        field: k,
        fieldId: FIELD_IDS[k as keyof typeof FIELD_IDS],
        message,
      }));
    setSummaryErrors(items);
    if (items.length > 0) {
      requestAnimationFrame(() => summaryRef.current?.focus());
    }
  };

  const validateMustHave = (): boolean => {
    const next: Record<string, string> = {};
    if (!pickupStreet.trim() && !pickupCoords) {
      next.pickupStreet = 'Vui lòng nhập địa chỉ hoặc ghim điểm đón trên bản đồ';
    } else if (pickupStreet.trim() && isLikelyOutsideDaNangAddress(pickupStreet)) {
      next.pickupStreet = 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.';
    }

    if (!dropoffStreet.trim() && !dropoffCoords) {
      next.dropoffStreet = 'Vui lòng nhập địa chỉ hoặc ghim điểm giao trên bản đồ';
    } else if (dropoffStreet.trim() && isLikelyOutsideDaNangAddress(dropoffStreet)) {
      next.dropoffStreet = 'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.';
    }

    if (!preferredTime || !isLeadTimeValid(preferredTime)) {
      next.preferredTime = 'Thời gian hẹn phải trước thời điểm hiện tại tối thiểu 2 giờ';
    }

    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateSupplementary = (): boolean => {
    const next: Record<string, string> = {};
    if (contactPhone.trim() && !/^[0-9+]{9,15}$/.test(contactPhone.trim())) {
      next.contactPhone = 'Số điện thoại liên hệ phải từ 9 đến 15 chữ số';
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const submitBooking = async (mode: 'chat-draft' | 'full') => {
    const activeSession = authService.getSession();
    if (!activeSession) {
      setErrors({ form: 'Vui lòng đăng nhập tài khoản khách hàng để gửi yêu cầu.' });
      onUnauthorized?.();
      return;
    }

    if (!validateMustHave()) {
      setStep(2);
      return;
    }
    if (mode === 'full' && !validateSupplementary()) {
      setStep(3);
      return;
    }

    setIsSubmitting(true);
    setFieldErrors({});

    const resolvedPickupAddress =
      pickupStreet.trim() ||
      (pickupCoords
        ? `Vị trí đã ghim trên bản đồ (${pickupCoords.latitude.toFixed(5)}, ${pickupCoords.longitude.toFixed(5)})`
        : '');
    const resolvedDropoffAddress =
      dropoffStreet.trim() ||
      (dropoffCoords
        ? `Vị trí đã ghim trên bản đồ (${dropoffCoords.latitude.toFixed(5)}, ${dropoffCoords.longitude.toFixed(5)})`
        : '');

    const payload: CreateBookingRequest = {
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
      phone: activeSession.customer.phone,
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
      customerNote: mode === 'full' ? customerNote.trim() || undefined : undefined,
      laborHelperCount: mode === 'full' ? laborHelperCount : 0,
      bulkyItems: mode === 'full' ? bulkyItems : [],
      pickupAccess: mode === 'full' ? pickupAccessPayload : null,
      dropoffAccess: mode === 'full' ? dropoffAccessPayload : null,
      serviceAreaConfirmed: true,
      customerId: activeSession.customer.id,
      ...(mode === 'chat-draft' ? { roomId: 'auto' } : {}),
    };

    try {
      const result = await bookingService.createBooking(payload);
      if (result.success && result.data) {
        if (mode === 'chat-draft' && onOpenChatWithBooking) {
          onOpenChatWithBooking(result.data);
        }
        setCreatedBooking(result.data);
      } else if (result.error) {
        if (result.error.unauthorized) {
          setErrors({ form: result.error.message });
          onUnauthorized?.();
          return;
        }
        if (result.error.details && Array.isArray(result.error.details)) {
          const detailMap: Record<string, string> = {};
          result.error.details.forEach((d) => {
            if (d.field && d.message) {
              detailMap[mapServerBookingErrorField(d.field)] = d.message;
            }
          });
          setFieldErrors(detailMap);
          setStep(2);
        } else {
          setErrors({ form: result.error.message });
        }
      }
    } catch {
      setErrors({
        form: isOffline
          ? 'Bạn đang ngoại tuyến. Vui lòng kết nối Internet để gửi yêu cầu đặt lịch.'
          : 'Lỗi kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setCreatedBooking(null);
    setStep(1);
    setInDaNang(true);
    setVehicleTier('VAN_500');
    setPickupStreet('');
    setDropoffStreet('');
    setPickupCoords(null);
    setDropoffCoords(null);
    setRoutePreview(null);
    setPreferredTime(toDatetimeLocalValue());
    setPickupFloors('');
    setPickupElevator('no');
    setPickupAlleyMeters('');
    setDropoffFloors('');
    setDropoffElevator('no');
    setDropoffAlleyMeters('');
    setLaborHelperCount(0);
    setBulkyItems([]);
    setCustomerNote('');
    setFieldErrors({});
  };

  return (
    <PageShell maxWidth={720}>
      <OfflineBanner
        isOffline={isOffline}
        message="Bạn đang ngoại tuyến. Yêu cầu đặt dịch vụ trực tuyến cần kết nối máy chủ."
      />

      <PageHeader
        title="Đặt Dịch Vụ Chuyển Trọ"
        description="Điền nhanh thông tin cơ bản theo từng bước. Có thể gửi nháp vào Chat để điều phối viên tư vấn thêm."
      />

      {!customerSession ? (
        <Box surface="default" border radius="md" className={styles.sectionCard} role="alert">
          <Stack gap="md" align="start">
            <Inline gap="xs" align="center">
              <Lock size={18} aria-hidden="true" />
              <Heading level={3} className={styles.sectionHeading}>
                Yêu cầu đăng nhập
              </Heading>
            </Inline>
            <Text variant="secondary">
              Bạn cần đăng nhập tài khoản khách hàng để tạo hoặc trao đổi tờ đơn chuyển trọ.
            </Text>
            {onNavigateLogin && (
              <Button variant="accent" htmlType="button" onClick={onNavigateLogin}>
                Đăng nhập để đặt dịch vụ
              </Button>
            )}
          </Stack>
        </Box>
      ) : createdBooking ? (
        <BookingSuccessCard
          booking={createdBooking}
          onReset={handleReset}
          onNavigateBookings={onNavigateBookings}
        />
      ) : (
        <Stack gap="md">
          {/* Progress Bar */}
          <Box surface="default" border radius="md" className={styles.wizardProgressCard}>
            <div className={styles.wizardProgressHeader}>
              <Text weight="semibold" variant="body-sm">
                {STEP_TITLES[step]}
              </Text>
              <span className={styles.wizardStepCount}>Bước {step} / 4</span>
            </div>
            <div className={styles.wizardStepTrack} aria-hidden="true">
              {([1, 2, 3, 4] as WizardStep[]).map((s) => (
                <div
                  key={s}
                  className={`${styles.wizardStepBar} ${s <= step ? styles.wizardStepBarActive : ''}`}
                />
              ))}
            </div>
          </Box>

          <ErrorSummary
            title="Vui lòng kiểm tra lại thông tin"
            errors={summaryErrors}
            summaryRef={summaryRef}
          />

          {errors.form && (
            <Box surface="default" border radius="md" className={styles.formErrorAlert} role="alert">
              <Inline gap="xs" align="center">
                <AlertCircle size={18} className={styles.formErrorIcon} aria-hidden="true" />
                <span className={styles.formErrorText}>{errors.form}</span>
              </Inline>
            </Box>
          )}

          {/* STEP 1: Gate Da Nang */}
          {step === 1 && (
            <Box surface="default" border radius="md" className={`${styles.sectionCard} ${styles.wizardStepPanel}`}>
              <Stack gap="md">
                <Heading level={3} className={styles.sectionHeading}>
                  Điểm đón và điểm đến có nằm trong TP. Đà Nẵng không?
                </Heading>
                <Text variant="secondary">
                  Hệ thống hiện chỉ điều phối xe chuyển trọ sinh viên trong địa bàn TP. Đà Nẵng.
                </Text>

                <div className={styles.gateOptionGrid}>
                  <Button
                    variant="ghost"
                    htmlType="button"
                    onClick={() => setInDaNang(true)}
                    className={`${styles.gateOptionCard} ${inDaNang === true ? styles.gateOptionCardSelected : ''}`}
                  >
                    <Text weight="semibold">Có, đều ở TP. Đà Nẵng</Text>
                    <Text variant="caption" color="secondary">
                      Hải Châu, Liên Chiểu, Thanh Khê, Sơn Trà, Ngũ Hành Sơn, Cẩm Lệ, Hòa Vang
                    </Text>
                  </Button>

                  <Button
                    variant="ghost"
                    htmlType="button"
                    onClick={() => setInDaNang(false)}
                    className={`${styles.gateOptionCard} ${inDaNang === false ? styles.gateOptionCardDanger : ''}`}
                  >
                    <Text weight="semibold">Không, có điểm ngoài Đà Nẵng</Text>
                    <Text variant="caption" color="secondary">
                      Tỉnh/thành khác (Quảng Nam, Huế, TP.HCM, Hà Nội...)
                    </Text>
                  </Button>
                </div>

                {inDaNang === false && (
                  <div className={styles.gateUnavailableBox} role="alert">
                    <Inline gap="xs" align="center">
                      <ShieldAlert size={18} aria-hidden="true" />
                      <Text weight="semibold">Dịch vụ hiện không khả dụng</Text>
                    </Inline>
                    <Text variant="body-sm">
                      Rất tiếc, chúng tôi chưa hỗ trợ tuyến ngoài TP. Đà Nẵng. Bạn không thể tiếp tục tạo đơn trên hệ thống.
                    </Text>
                  </div>
                )}
              </Stack>
            </Box>
          )}

          {/* STEP 2: Must-have */}
          {step === 2 && (
            <Box surface="default" border radius="md" className={`${styles.sectionCard} ${styles.wizardStepPanel}`}>
              <Stack gap="md">
                <Heading level={3} className={styles.sectionHeading}>
                  Chọn loại xe &amp; lộ trình cơ bản
                </Heading>

                <div className={styles.gateOptionGrid}>
                  {VEHICLE_TIER_OPTIONS.map((opt) => {
                    const selected = vehicleTier === opt.tier;
                    return (
                      <Button
                        key={opt.tier}
                        variant="ghost"
                        htmlType="button"
                        onClick={() => setVehicleTier(opt.tier)}
                        className={`${styles.gateOptionCard} ${selected ? styles.gateOptionCardSelected : ''}`}
                      >
                        <Inline gap="xs" align="center">
                          <Truck size={15} aria-hidden="true" />
                          <Text weight="semibold" variant="body-sm">
                            {opt.label}
                          </Text>
                        </Inline>
                        <Text variant="caption" color="secondary">
                          {opt.capacityHint}
                        </Text>
                      </Button>
                    );
                  })}
                </div>

                <FormField
                  id={FIELD_IDS.pickupStreet}
                  label="Địa chỉ đón (Nơi ở cũ)"
                  required={!pickupCoords}
                  error={errors.pickupStreet}
                  helperText={
                    pickupCoords
                      ? `Đã ghim tọa độ (${pickupCoords.latitude.toFixed(5)}, ${pickupCoords.longitude.toFixed(5)}). Có thể nhập thêm số phòng/kiệt.`
                      : undefined
                  }
                >
                  <Input
                    value={pickupStreet}
                    onChange={(e) => setPickupStreet(e.target.value)}
                    placeholder="VD: KTX Khu Tây, Hòa Khánh Bắc, Liên Chiểu"
                    className={styles.touchControl}
                  />
                </FormField>

                <FormField
                  id={FIELD_IDS.dropoffStreet}
                  label="Địa chỉ giao (Nơi ở mới)"
                  required={!dropoffCoords}
                  error={errors.dropoffStreet}
                  helperText={
                    dropoffCoords
                      ? `Đã ghim tọa độ (${dropoffCoords.latitude.toFixed(5)}, ${dropoffCoords.longitude.toFixed(5)}). Có thể nhập thêm số phòng/kiệt.`
                      : undefined
                  }
                >
                  <Input
                    value={dropoffStreet}
                    onChange={(e) => setDropoffStreet(e.target.value)}
                    placeholder="VD: 120 Nguyễn Văn Linh, Hải Châu"
                    className={styles.touchControl}
                  />
                </FormField>

                <FormField
                  id={FIELD_IDS.preferredTime}
                  label="Thời gian hẹn đón"
                  required
                  error={errors.preferredTime}
                  helperText="Đăng ký trước tối thiểu 2 giờ"
                >
                  <Input
                    type="datetime-local"
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className={styles.touchControl}
                  />
                </FormField>

                <Suspense fallback={<Text variant="caption">Đang tải bản đồ...</Text>}>
                  <BookingRouteMap
                    pickup={pickupCoords}
                    dropoff={dropoffCoords}
                    onChangePickup={(pt, label) => {
                      setPickupCoords(pt);
                      if (label) setPickupStreet(label);
                    }}
                    onChangeDropoff={(pt, label) => {
                      setDropoffCoords(pt);
                      if (label) setDropoffStreet(label);
                    }}
                    onPreviewChange={setRoutePreview}
                  />
                </Suspense>
              </Stack>
            </Box>
          )}

          {/* STEP 3: Supplementary (Optional) */}
          {step === 3 && (
            <Box surface="default" border radius="md" className={`${styles.sectionCard} ${styles.wizardStepPanel}`}>
              <Stack gap="md">
                <Inline justify="space-between" align="center" wrap>
                  <Heading level={3} className={styles.sectionHeading}>
                    Thông tin bổ sung (Có thể điền sau qua Chat)
                  </Heading>
                  <StatusBadge status="PENDING_SYNC" label="Tùy chọn" />
                </Inline>

                <div className={styles.addressGroupCard}>
                  <Stack gap="sm">
                    <Text weight="semibold" variant="body-sm">
                      Điểm đón: Tầng &amp; Hẻm
                    </Text>
                    <div className={styles.addressMetaGrid}>
                      <FormField label="Số tầng (0 = trệt)">
                        <Input
                          inputMode="numeric"
                          value={pickupFloors}
                          onChange={(e) => setPickupFloors(e.target.value)}
                          placeholder="VD: 0, 3"
                          className={styles.touchControl}
                        />
                      </FormField>
                      <FormField label="Thang máy">
                        <Select
                          value={pickupElevator}
                          onChange={(v) => setPickupElevator(v as 'yes' | 'no')}
                          options={[
                            { value: 'no', label: 'Không (Thang bộ)' },
                            { value: 'yes', label: 'Có thang máy' },
                          ]}
                        />
                      </FormField>
                      <FormField label="Hẻm đi bộ (mét)">
                        <Input
                          inputMode="numeric"
                          value={pickupAlleyMeters}
                          onChange={(e) => setPickupAlleyMeters(e.target.value)}
                          placeholder="VD: 0, 30"
                          className={styles.touchControl}
                        />
                      </FormField>
                    </div>
                  </Stack>
                </div>

                <div className={styles.addressGroupCard}>
                  <Stack gap="sm">
                    <Text weight="semibold" variant="body-sm">
                      Điểm giao: Tầng &amp; Hẻm
                    </Text>
                    <div className={styles.addressMetaGrid}>
                      <FormField label="Số tầng (0 = trệt)">
                        <Input
                          inputMode="numeric"
                          value={dropoffFloors}
                          onChange={(e) => setDropoffFloors(e.target.value)}
                          placeholder="VD: 0, 2"
                          className={styles.touchControl}
                        />
                      </FormField>
                      <FormField label="Thang máy">
                        <Select
                          value={dropoffElevator}
                          onChange={(v) => setDropoffElevator(v as 'yes' | 'no')}
                          options={[
                            { value: 'no', label: 'Không (Thang bộ)' },
                            { value: 'yes', label: 'Có thang máy' },
                          ]}
                        />
                      </FormField>
                      <FormField label="Hẻm đi bộ (mét)">
                        <Input
                          inputMode="numeric"
                          value={dropoffAlleyMeters}
                          onChange={(e) => setDropoffAlleyMeters(e.target.value)}
                          placeholder="VD: 0, 20"
                          className={styles.touchControl}
                        />
                      </FormField>
                    </div>
                  </Stack>
                </div>

                <div className={styles.addressGroupCard}>
                  <Inline justify="space-between" align="center">
                    <Text weight="medium" variant="body-sm">
                      Nhân công bốc xếp hỗ trợ
                    </Text>
                    <Inline gap="xs" align="center">
                      <Button
                        variant="secondary"
                        htmlType="button"
                        disabled={laborHelperCount <= 0}
                        onClick={() => setLaborHelperCount((c) => Math.max(0, c - 1))}
                        aria-label="Giảm nhân công"
                      >
                        <Minus size={16} aria-hidden="true" />
                      </Button>
                      <Text weight="semibold">{laborHelperCount}</Text>
                      <Button
                        variant="secondary"
                        htmlType="button"
                        disabled={laborHelperCount >= 5}
                        onClick={() => setLaborHelperCount((c) => Math.min(5, c + 1))}
                        aria-label="Tăng nhân công"
                      >
                        <Plus size={16} aria-hidden="true" />
                      </Button>
                    </Inline>
                  </Inline>
                </div>

                <div className={styles.addressGroupCard}>
                  <Stack gap="xs">
                    <Text weight="semibold" variant="body-sm">
                      Đồ cồng kềnh (nếu có)
                    </Text>
                    <div className={styles.gateOptionGrid}>
                      {BULKY_ITEM_OPTIONS.map((opt) => {
                        const qty = getBulkyItemQuantity(bulkyItems, opt.type);
                        return (
                          <Inline key={opt.type} justify="space-between" align="center">
                            <Text variant="body-sm">{opt.label}</Text>
                            <Inline gap="xs" align="center">
                              <Button
                                variant="secondary"
                                size="small"
                                htmlType="button"
                                disabled={qty <= 0}
                                onClick={() =>
                                  setBulkyItems((prev) => updateBulkyItemQuantity(prev, opt.type, -1))
                                }
                                aria-label={`Giảm ${opt.label}`}
                              >
                                <Minus size={14} aria-hidden="true" />
                              </Button>
                              <Text weight="semibold">{qty}</Text>
                              <Button
                                variant="secondary"
                                size="small"
                                htmlType="button"
                                onClick={() =>
                                  setBulkyItems((prev) => updateBulkyItemQuantity(prev, opt.type, 1))
                                }
                                aria-label={`Tăng ${opt.label}`}
                              >
                                <Plus size={14} aria-hidden="true" />
                              </Button>
                            </Inline>
                          </Inline>
                        );
                      })}
                    </div>
                  </Stack>
                </div>

                <FormField
                  id={FIELD_IDS.contactPhone}
                  label="SĐT liên hệ thực tế"
                  error={errors.contactPhone}
                >
                  <Input
                    type="tel"
                    inputMode="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="VD: 0901234567"
                    className={styles.touchControl}
                  />
                </FormField>

                <FormField label="Ghi chú thêm (Tùy chọn)">
                  <Input
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Đồ dễ vỡ, giờ xe vào được..."
                    className={styles.touchControl}
                  />
                </FormField>

                <BookingPresenceFields
                  {...presenceState}
                  onChange={setPresenceState}
                  errors={{
                    pickupContact: errors.pickupContact,
                    dropoffContact: errors.dropoffContact,
                  }}
                />
              </Stack>
            </Box>
          )}

          {/* STEP 4: Review & Submit */}
          {step === 4 && (
            <Box surface="default" border radius="md" className={`${styles.sectionCard} ${styles.wizardStepPanel}`}>
              <Stack gap="md">
                <Inline justify="space-between" align="center" wrap>
                  <Heading level={3} className={styles.sectionHeading}>
                    Kiểm tra tờ đơn trước khi gửi
                  </Heading>
                  <StatusBadge
                    status={isCompleteDetails ? 'ACTIVE' : 'PENDING_SYNC'}
                    label={isCompleteDetails ? 'Đầy đủ thông tin' : 'Cơ bản — có thể bổ sung sau'}
                  />
                </Inline>

                <div>
                  <div className={styles.summaryListRow}>
                    <Text color="secondary">Loại xe</Text>
                    <Text weight="semibold">{selectedVehicle.label}</Text>
                  </div>
                  <div className={styles.summaryListRow}>
                    <Text color="secondary">Điểm đón</Text>
                    <Text weight="medium">{pickupStreet}</Text>
                  </div>
                  <div className={styles.summaryListRow}>
                    <Text color="secondary">Điểm giao</Text>
                    <Text weight="medium">{dropoffStreet}</Text>
                  </div>
                  <div className={styles.summaryListRow}>
                    <Text color="secondary">Thời gian</Text>
                    <Text weight="semibold">
                      {new Date(preferredTime).toLocaleString('vi-VN')}
                    </Text>
                  </div>
                  <div className={styles.summaryListRow}>
                    <Text color="secondary">Nhân công bốc xếp</Text>
                    <Text weight="medium">{laborHelperCount} người</Text>
                  </div>
                </div>

                <EconomyQuoteSummaryCard
                  breakdown={clientEconomyPreview}
                  estimatedPrice={clientEconomyPreview?.baseTotalVnd ?? null}
                  isPreliminary={!isCompleteDetails}
                />
              </Stack>
            </Box>
          )}

          {/* Sticky Mobile Footer Navigation */}
          <div className={styles.wizardStickyFooter}>
            <div className={styles.wizardFooterActions}>
              {step > 1 && (
                <Button
                  variant="secondary"
                  htmlType="button"
                  onClick={() => setStep((s) => (s - 1) as WizardStep)}
                  icon={<ArrowLeft size={16} aria-hidden="true" />}
                  className={styles.wizardSecondaryAction}
                >
                  Quay lại
                </Button>
              )}

              {step === 1 && (
                <Button
                  variant="accent"
                  htmlType="button"
                  disabled={inDaNang !== true}
                  onClick={() => setStep(2)}
                  icon={<ArrowRight size={16} aria-hidden="true" />}
                  className={styles.wizardPrimaryAction}
                >
                  Tiếp tục nhập thông tin
                </Button>
              )}

              {step === 2 && (
                <>
                  <Button
                    variant="secondary"
                    htmlType="button"
                    disabled={isOffline || isSubmitting}
                    loading={isSubmitting}
                    onClick={() => submitBooking('chat-draft')}
                    icon={<MessageSquare size={16} aria-hidden="true" />}
                    className={styles.wizardSecondaryAction}
                  >
                    Lưu &amp; Nhờ tư vấn qua Chat
                  </Button>
                  <Button
                    variant="accent"
                    htmlType="button"
                    onClick={() => {
                      if (validateMustHave()) setStep(3);
                    }}
                    icon={<ArrowRight size={16} aria-hidden="true" />}
                    className={styles.wizardPrimaryAction}
                  >
                    Điền thông tin bổ sung
                  </Button>
                </>
              )}

              {step === 3 && (
                <>
                  <Button
                    variant="secondary"
                    htmlType="button"
                    onClick={() => setStep(4)}
                    className={styles.wizardSecondaryAction}
                  >
                    Bỏ qua &amp; Xem giá
                  </Button>
                  <Button
                    variant="accent"
                    htmlType="button"
                    onClick={() => {
                      if (validateSupplementary()) setStep(4);
                    }}
                    icon={<ArrowRight size={16} aria-hidden="true" />}
                    className={styles.wizardPrimaryAction}
                  >
                    Xem báo giá
                  </Button>
                </>
              )}

              {step === 4 && (
                <Button
                  variant="accent"
                  htmlType="button"
                  disabled={isOffline || isSubmitting}
                  loading={isSubmitting}
                  onClick={() => submitBooking('full')}
                  icon={<CheckCircle2 size={16} aria-hidden="true" />}
                  className={styles.wizardPrimaryAction}
                >
                  {isSubmitting ? 'Đang gửi...' : 'Xác Nhận Gửi Đơn'}
                </Button>
              )}
            </div>
          </div>
        </Stack>
      )}
    </PageShell>
  );
};
