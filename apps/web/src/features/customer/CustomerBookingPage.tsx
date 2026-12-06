import React, { Suspense, lazy, useRef, useState } from 'react';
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
} from '@/design-system';
import {
  BookingModel,
  SERVICE_PACKAGES,
  ServicePackage,
  CreateBookingRequest,
  GeoPoint,
} from '@student-moving/shared';
import { authService } from '../../services/auth.service';
import { bookingService } from '../../services/booking.service';

const BookingRouteMap = lazy(() =>
  import('../../components/map/BookingRouteMap').then((m) => ({
    default: m.BookingRouteMap,
  }))
);
import { PackageSelector } from './components/PackageSelector';
import { VolumeEstimator } from './components/VolumeEstimator';
import { BookingSuccessCard } from './components/BookingSuccessCard';
import {
  formatAccessAddress,
  validateBookingFormInput,
} from './utils/bookingFormHelpers';
import {
  MapPin,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Lock,
  Sparkles,
} from 'lucide-react';
import styles from './CustomerBookingPage.module.css';

export interface CustomerBookingPageProps {
  isOffline: boolean;
  onNavigateBookings?: () => void;
  onNavigateLogin?: () => void;
  onUnauthorized?: () => void;
}

const BOOKING_FIELD_IDS = {
  volume: 'booking-volume',
  pickupStreet: 'booking-pickup-street',
  dropoffStreet: 'booking-dropoff-street',
  phone: 'booking-phone',
  preferredTime: 'booking-preferred-time',
} as const;

const FIELD_LABELS: Record<string, string> = {
  volume: 'Thể tích xác nhận (m³)',
  pickupStreet: 'Địa chỉ đón (Nơi ở cũ)',
  dropoffStreet: 'Địa chỉ giao (Nơi ở mới)',
  phone: 'Số điện thoại sinh viên',
  preferredTime: 'Thời gian mong muốn đón đồ',
};

function buildSummaryItems(errorMap: Record<string, string>): ErrorSummaryItem[] {
  return Object.entries(errorMap)
    .filter(([key, msg]) => key !== 'form' && Boolean(msg))
    .map(([key, message]) => ({
      field: FIELD_LABELS[key] || key,
      fieldId: BOOKING_FIELD_IDS[key as keyof typeof BOOKING_FIELD_IDS],
      message,
    }));
}

export const CustomerBookingPage: React.FC<CustomerBookingPageProps> = ({
  isOffline,
  onNavigateBookings,
  onNavigateLogin,
  onUnauthorized,
}) => {
  // Read query params from URL if navigated from /services or /pricing
  const getInitialParams = () => {
    const params = new URLSearchParams(window.location.search);
    const pkgParam = params.get('package');
    const volParam = params.get('volume');
    return {
      packageId: pkgParam || null,
      volume: volParam ? parseFloat(volParam) : null,
    };
  };

  const initialParams = getInitialParams();

  // Require authenticated customer session
  const customerSession = authService.getSession();
  const [phone, setPhone] = useState(customerSession?.customer.phone || '');

  // Package & Volume
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(initialParams.packageId);
  const [volume, setVolume] = useState<string>(() => {
    if (initialParams.volume && initialParams.volume > 0) return String(initialParams.volume);
    if (initialParams.packageId) {
      const found = SERVICE_PACKAGES.find((p) => p.id === initialParams.packageId);
      if (found) return String(found.defaultBaseVolume);
    }
    return '3.5';
  });

  const [showEstimator, setShowEstimator] = useState(false);

  // Addresses and accessibility metadata
  const [pickupStreet, setPickupStreet] = useState('KTX Khu A, DHQG TP.HCM, Linh Trung, Thu Duc');
  const [pickupFloor, setPickupFloor] = useState('4');
  const [pickupElevator, setPickupElevator] = useState<'yes' | 'no'>('no');
  const [pickupAlley, setPickupAlley] = useState<'truck' | 'walk'>('truck');

  const [dropoffStreet, setDropoffStreet] = useState('123 Vo Van Ngan, Linh Chieu, Thu Duc');
  const [dropoffFloor, setDropoffFloor] = useState('1');
  const [dropoffElevator, setDropoffElevator] = useState<'yes' | 'no'>('no');
  const [pickupCoords, setPickupCoords] = useState<GeoPoint | null>(null);
  const [dropoffCoords, setDropoffCoords] = useState<GeoPoint | null>(null);
  const [dropoffAlley, setDropoffAlley] = useState<'truck' | 'walk'>('truck');

  // Preferred time (default: 3 hours in future)
  const getDefaultTime = () => {
    const d = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [preferredTime, setPreferredTime] = useState(getDefaultTime);
  const [customerNote, setCustomerNote] = useState('');

  // UI State
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdBooking, setCreatedBooking] = useState<BookingModel | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const handleSelectPackage = (pkg: ServicePackage) => {
    setSelectedPackageId(pkg.id);
    setVolume(String(pkg.defaultBaseVolume));
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy.volume;
      return copy;
    });
  };

  const handleApplyEstimatorVolume = (calculatedVol: number) => {
    setVolume(String(calculatedVol));
    setShowEstimator(false);
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy.volume;
      return copy;
    });
  };

  const validateForm = (): boolean => {
    const newErrors = validateBookingFormInput({
      phone,
      pickupStreet,
      dropoffStreet,
      volume,
      preferredTime,
    });
    setErrors(newErrors);
    const items = buildSummaryItems(newErrors);
    setSummaryErrors(items);
    if (items.length > 0) {
      requestAnimationFrame(() => summaryRef.current?.focus());
    }
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeSession = authService.getSession();
    if (!activeSession) {
      setErrors({ form: 'Vui lòng đăng nhập tài khoản khách hàng để gửi yêu cầu đặt dịch vụ.' });
      onUnauthorized?.();
      return;
    }
    if (!validateForm()) return;

    setIsSubmitting(true);
    setErrors({});
    setSummaryErrors([]);

    // Standardize access parameters into address according to FR-01.3
    const finalPickup = formatAccessAddress(pickupStreet, pickupFloor, pickupElevator, pickupAlley);
    const finalDropoff = formatAccessAddress(dropoffStreet, dropoffFloor, dropoffElevator, dropoffAlley);

    const payload: CreateBookingRequest = {
      pickupAddress: finalPickup,
      dropoffAddress: finalDropoff,
      pickupLat: pickupCoords?.latitude ?? null,
      pickupLng: pickupCoords?.longitude ?? null,
      dropoffLat: dropoffCoords?.latitude ?? null,
      dropoffLng: dropoffCoords?.longitude ?? null,
      estimatedVolume: parseFloat(volume),
      preferredTime: new Date(preferredTime).toISOString(),
      phone: phone.trim(),
      customerNote: customerNote.trim() || undefined,
      customerId: activeSession.customer.id,
      packageId: selectedPackageId || undefined,
    };

    try {
      const result = await bookingService.createBooking(payload);

      if (result.success && result.data) {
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
            if (d.field && d.message) detailMap[d.field] = d.message;
          });
          setErrors(detailMap);
          const items = buildSummaryItems(detailMap);
          setSummaryErrors(items);
          if (items.length > 0) {
            requestAnimationFrame(() => summaryRef.current?.focus());
          }
        } else {
          setErrors({ form: result.error.message });
        }
      }
    } catch {
      if (isOffline) {
        setErrors({ form: 'Bạn đang ngoại tuyến. Vui lòng kết nối Internet để gửi yêu cầu đặt lịch.' });
      } else {
        setErrors({ form: 'Lỗi kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.' });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setCreatedBooking(null);
    setSelectedPackageId(null);
    setVolume('3.5');
    setCustomerNote('');
    setPreferredTime(getDefaultTime());
    setErrors({});
    setSummaryErrors([]);
  };

  return (
    <PageShell maxWidth={840}>
      <OfflineBanner
        isOffline={isOffline}
        message="Bạn đang ngoại tuyến. Yêu cầu đặt dịch vụ trực tuyến cần kết nối máy chủ để lưu trữ và phân bổ xe."
      />

      <PageHeader
        title="Đặt Dịch Vụ Chuyển Trọ Sinh Viên"
        description="Ước tính khối lượng đồ đạc trực quan, điền thông tin địa chỉ tiếp cận và đặt lịch chuyển trọ nhanh chóng dưới 3 phút."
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
              Bạn cần đăng nhập tài khoản khách hàng để truy cập biểu mẫu và gửi yêu cầu đặt dịch vụ chuyển trọ.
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
        <form onSubmit={handleSubmit} noValidate>
          <Stack gap="lg">
            {/* Focusable Validation Error Summary */}
            <ErrorSummary
              title="Vui lòng kiểm tra lại thông tin đặt dịch vụ"
              errors={summaryErrors}
              summaryRef={summaryRef}
            />

            {/* Global Form Error Alert */}
            {errors.form && (
              <Box
                surface="default"
                border
                radius="md"
                className={styles.formErrorAlert}
                role="alert"
              >
                <Inline gap="xs" align="center">
                  <AlertCircle size={18} className={styles.formErrorIcon} aria-hidden="true" />
                  <span className={styles.formErrorText}>
                    {errors.form}
                  </span>
                </Inline>
              </Box>
            )}

            {/* Step 1: Package Selection */}
            <Box surface="default" border radius="md" className={styles.sectionCard}>
              <PackageSelector
                selectedPackageId={selectedPackageId}
                onSelectPackage={handleSelectPackage}
              />
            </Box>

            {/* Step 2: Volume & Interactive Estimator */}
            <Box surface="default" border radius="md" className={styles.sectionCard}>
              <Stack gap="md">
                <Inline justify="space-between" align="center" wrap className={styles.estimatorToggleRow}>
                  <div className={styles.estimatorToggleCopy}>
                    <Heading level={3} className={styles.sectionHeading}>
                      Khối lượng đồ đạc ước tính (m³) *
                    </Heading>
                    <p className={styles.captionText}>
                      Nhập trực tiếp hoặc sử dụng công cụ tính thể tích đồ trọ sinh viên
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="small"
                    htmlType="button"
                    onClick={() => setShowEstimator((prev) => !prev)}
                    className={styles.estimatorToggleBtn}
                    icon={<Sparkles size={16} className={styles.estimatorSparkleIcon} aria-hidden="true" />}
                  >
                    <span>{showEstimator ? 'Thu gọn bộ tính' : 'Mở bộ tính đồ đạc'}</span>
                    {showEstimator ? (
                      <ChevronUp size={16} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={16} aria-hidden="true" />
                    )}
                  </Button>
                </Inline>

                {showEstimator && (
                  <VolumeEstimator onApplyVolume={handleApplyEstimatorVolume} />
                )}

                <div className={styles.volumeInputWrapper}>
                  <FormField
                    id={BOOKING_FIELD_IDS.volume}
                    label="Thể tích xác nhận (m³)"
                    required
                    error={errors.volume}
                    helperText="Quy đổi tham khảo: 1 xe ba gác ~ 2 m³, xe van 500kg ~ 4 m³"
                  >
                    <Input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="50"
                      value={volume}
                      onChange={(e) => setVolume(e.target.value)}
                      placeholder="Ví dụ: 3.5"
                      required
                      className={styles.volumeInput}
                    />
                  </FormField>
                </div>
              </Stack>
            </Box>

            {/* Step 3: Location & Accessibility Parameters */}
            <Box surface="default" border radius="md" className={styles.sectionCard}>
              <Stack gap="md">
                <Heading level={3} className={styles.sectionHeading}>
                  Thông tin địa điểm &amp; Tiếp cận hiện trường *
                </Heading>

                <Suspense fallback={<Text variant="caption" color="secondary">Đang tải bản đồ...</Text>}>
                  <BookingRouteMap
                    pickup={pickupCoords}
                    dropoff={dropoffCoords}
                    onChangePickup={(point, label) => {
                      setPickupCoords(point);
                      if (label) setPickupStreet(label);
                    }}
                    onChangeDropoff={(point, label) => {
                      setDropoffCoords(point);
                      if (label) setDropoffStreet(label);
                    }}
                  />
                </Suspense>

                {/* Pickup Address Group */}
                <div className={styles.addressGroupCard}>
                  <Stack gap="sm">
                    <Inline gap="xs" align="center">
                      <MapPin size={16} className={styles.pickupPinIcon} aria-hidden="true" />
                      <Text weight="semibold" variant="body-sm" className={styles.smallText}>
                        Địa chỉ đón (Nơi ở cũ)
                      </Text>
                    </Inline>

                    <FormField
                      id={BOOKING_FIELD_IDS.pickupStreet}
                      label="Địa chỉ cụ thể"
                      required
                      error={errors.pickupStreet}
                    >
                      <Input
                        value={pickupStreet}
                        onChange={(e) => setPickupStreet(e.target.value)}
                        placeholder="Số phòng/tầng, tên KTX, số nhà, đường, phường, quận..."
                        required
                        className={styles.touchControl}
                      />
                    </FormField>

                    <div className={styles.addressMetaGrid}>
                      <FormField label="Số tầng">
                        <Input
                          value={pickupFloor}
                          onChange={(e) => setPickupFloor(e.target.value)}
                          placeholder="Ví dụ: 3 (hoặc Trệt)"
                          className={styles.touchControl}
                        />
                      </FormField>

                      <FormField label="Thang máy">
                        <Select
                          value={pickupElevator}
                          onChange={(val) => setPickupElevator(val as 'yes' | 'no')}
                          options={[
                            { value: 'no', label: 'Không có (Thang bộ)' },
                            { value: 'yes', label: 'Có thang máy' },
                          ]}
                          className={styles.fullWidthControl}
                        />
                      </FormField>

                      <FormField label="Tiếp cận xe tải">
                        <Select
                          value={pickupAlley}
                          onChange={(val) => setPickupAlley(val as 'truck' | 'walk')}
                          options={[
                            { value: 'truck', label: 'Xe tải vào tận nơi' },
                            { value: 'walk', label: 'Hẻm sâu đi bộ > 50m' },
                          ]}
                          className={styles.fullWidthControl}
                        />
                      </FormField>
                    </div>
                  </Stack>
                </div>

                {/* Dropoff Address Group */}
                <div className={styles.addressGroupCard}>
                  <Stack gap="sm">
                    <Inline gap="xs" align="center">
                      <MapPin size={16} className={styles.dropoffPinIcon} aria-hidden="true" />
                      <Text weight="semibold" variant="body-sm" className={styles.smallText}>
                        Địa chỉ giao (Nơi ở mới)
                      </Text>
                    </Inline>

                    <FormField
                      id={BOOKING_FIELD_IDS.dropoffStreet}
                      label="Địa chỉ cụ thể"
                      required
                      error={errors.dropoffStreet}
                    >
                      <Input
                        value={dropoffStreet}
                        onChange={(e) => setDropoffStreet(e.target.value)}
                        placeholder="Số phòng/tầng, số nhà, đường, phường, quận..."
                        required
                        className={styles.touchControl}
                      />
                    </FormField>

                    <div className={styles.addressMetaGrid}>
                      <FormField label="Số tầng">
                        <Input
                          value={dropoffFloor}
                          onChange={(e) => setDropoffFloor(e.target.value)}
                          placeholder="Ví dụ: 1 (hoặc Trệt)"
                          className={styles.touchControl}
                        />
                      </FormField>

                      <FormField label="Thang máy">
                        <Select
                          value={dropoffElevator}
                          onChange={(val) => setDropoffElevator(val as 'yes' | 'no')}
                          options={[
                            { value: 'no', label: 'Không có (Thang bộ)' },
                            { value: 'yes', label: 'Có thang máy' },
                          ]}
                          className={styles.fullWidthControl}
                        />
                      </FormField>

                      <FormField label="Tiếp cận xe tải">
                        <Select
                          value={dropoffAlley}
                          onChange={(val) => setDropoffAlley(val as 'truck' | 'walk')}
                          options={[
                            { value: 'truck', label: 'Xe tải vào tận nơi' },
                            { value: 'walk', label: 'Hẻm sâu đi bộ > 50m' },
                          ]}
                          className={styles.fullWidthControl}
                        />
                      </FormField>
                    </div>
                  </Stack>
                </div>
              </Stack>
            </Box>

            {/* Step 4: Schedule & Contact Info */}
            <Box surface="default" border radius="md" className={styles.sectionCard}>
              <Stack gap="md">
                <Heading level={3} className={styles.sectionHeading}>
                  Lịch trình &amp; Liên hệ nhận việc *
                </Heading>

                <div className={styles.scheduleGrid}>
                  <FormField
                    id={BOOKING_FIELD_IDS.phone}
                    label="Số điện thoại sinh viên"
                    required
                    error={errors.phone}
                    helperText="Nhân viên điều phối sẽ gọi xác nhận trước khi xuất bến"
                  >
                    <Input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ví dụ: 0901234567"
                      required
                      className={styles.touchControl}
                    />
                  </FormField>

                  <FormField
                    id={BOOKING_FIELD_IDS.preferredTime}
                    label="Thời gian mong muốn đón đồ"
                    required
                    error={errors.preferredTime}
                    helperText="Đăng ký trước tối thiểu 2 giờ để điều phối viên kịp sắp xe"
                  >
                    <Input
                      type="datetime-local"
                      value={preferredTime}
                      onChange={(e) => setPreferredTime(e.target.value)}
                      required
                      className={styles.touchControl}
                    />
                  </FormField>
                </div>

                <FormField
                  label="Ghi chú thêm cho đội ngũ vận chuyển (Tùy chọn)"
                  helperText="Ví dụ: có đồ thủy tinh dễ vỡ, thùng sách nặng, cần hỗ trợ khuân vác..."
                >
                  <Input
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Nhập ghi chú hoặc yêu cầu đặc biệt..."
                    className={styles.touchControl}
                  />
                </FormField>
              </Stack>
            </Box>

            {/* Submission Actions */}
            <Box
              surface="default"
              border
              radius="md"
              className={styles.submitBar}
            >
              <Inline justify="space-between" align="center" wrap className={styles.submitBarInner}>
                <p className={`${styles.captionText} ${styles.submitDisclaimer}`}>
                  Bằng việc gửi yêu cầu, bạn đồng ý với chính sách phục vụ chuyển trọ sinh viên minh bạch giá.
                </p>

                <Inline gap="sm" wrap className={styles.submitActions}>
                  <Button
                    variant="secondary"
                    htmlType="button"
                    onClick={handleReset}
                    className={styles.touchControl}
                  >
                    Làm mới
                  </Button>
                  <Button
                    variant="accent"
                    htmlType="submit"
                    loading={isSubmitting}
                    disabled={isOffline || isSubmitting}
                    className={styles.submitButton}
                  >
                    {isSubmitting ? 'Đang gửi...' : 'Xác Nhận Đặt Chuyển Trọ'}
                  </Button>
                </Inline>
              </Inline>
            </Box>
          </Stack>
        </form>
      )}
    </PageShell>
  );
};
