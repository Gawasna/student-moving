import React, { useState } from 'react';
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
} from '@/design-system';
import {
  BookingModel,
  SERVICE_PACKAGES,
  ServicePackage,
  CreateBookingRequest,
  ApiResponse,
} from '@student-moving/shared';
import { authService } from '../../services/auth.service';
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
  Sparkles,
} from 'lucide-react';

export interface CustomerBookingPageProps {
  isOffline: boolean;
}

export const CustomerBookingPage: React.FC<CustomerBookingPageProps> = ({ isOffline }) => {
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

  // Active user or guest phone
  const customerSession = authService.getSession();
  const [phone, setPhone] = useState(customerSession?.customer.phone || '0901234567');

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
  const [dropoffAlley, setDropoffAlley] = useState<'truck' | 'walk'>('truck');

  // Preferred time (default: 3 hours in future)
  const getDefaultTime = () => {
    const d = new Date(Date.now() + 3 * 60 * 60 * 1000);
    // Format YYYY-MM-DDTHH:mm for datetime-local input
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [preferredTime, setPreferredTime] = useState(getDefaultTime);
  const [customerNote, setCustomerNote] = useState('');

  // UI State
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdBooking, setCreatedBooking] = useState<BookingModel | null>(null);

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
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    setErrors({});

    // Standardize access parameters into address according to FR-01.3
    const finalPickup = formatAccessAddress(pickupStreet, pickupFloor, pickupElevator, pickupAlley);
    const finalDropoff = formatAccessAddress(dropoffStreet, dropoffFloor, dropoffElevator, dropoffAlley);

    const payload: CreateBookingRequest = {
      pickupAddress: finalPickup,
      dropoffAddress: finalDropoff,
      estimatedVolume: parseFloat(volume),
      preferredTime: new Date(preferredTime).toISOString(),
      phone: phone.trim(),
      customerNote: customerNote.trim() || undefined,
      customerId: customerSession?.customer.id || undefined,
      packageId: selectedPackageId || undefined,
    };

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json: ApiResponse<BookingModel> = await res.json();

      if (res.ok && json.success && json.data) {
        setCreatedBooking(json.data);
      } else {
        if (json.error?.details && Array.isArray(json.error.details)) {
          const detailMap: Record<string, string> = {};
          json.error.details.forEach((d: any) => {
            if (d.field && d.message) detailMap[d.field] = d.message;
          });
          setErrors(detailMap);
        } else {
          setErrors({ form: json.error?.message || 'Không thể tạo đơn đặt lịch. Vui lòng thử lại.' });
        }
      }
    } catch {
      // Offline fallback: when server is unreachable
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

      {createdBooking ? (
        <BookingSuccessCard booking={createdBooking} onReset={handleReset} />
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <Stack gap="lg">
            {/* Global Form Error Alert */}
            {errors.form && (
              <Box
                surface="default"
                border
                radius="md"
                padding="var(--space-3, 12px)"
                style={{
                  background: 'var(--color-error-subtle, #fef2f2)',
                  borderColor: 'var(--color-error-border, #fecaca)',
                }}
              >
                <Inline gap="xs" align="center">
                  <AlertCircle size={18} color="var(--color-error, #ef4444)" />
                  <Text weight="medium" style={{ color: 'var(--color-error-text, #991b1b)', fontSize: 'var(--font-size-sm, 14px)' }}>
                    {errors.form}
                  </Text>
                </Inline>
              </Box>
            )}

            {/* Step 1: Package Selection */}
            <Box surface="default" border radius="md" padding="var(--space-4, 16px)">
              <PackageSelector
                selectedPackageId={selectedPackageId}
                onSelectPackage={handleSelectPackage}
              />
            </Box>

            {/* Step 2: Volume & Interactive Estimator */}
            <Box surface="default" border radius="md" padding="var(--space-4, 16px)">
              <Stack gap="md">
                <Inline justify="space-between" align="center" style={{ flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <Heading level={3} style={{ fontSize: 'var(--font-size-base, 16px)', margin: 0 }}>
                      Khối lượng đồ đạc ước tính (m³) *
                    </Heading>
                    <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 12px)' }}>
                      Nhập trực tiếp hoặc sử dụng công cụ tính thể tích đồ trọ sinh viên
                    </Text>
                  </div>

                  <Button
                    variant="default"
                    size="small"
                    htmlType="button"
                    onClick={() => setShowEstimator((prev) => !prev)}
                    style={{ minHeight: '44px' }}
                  >
                    <Sparkles size={16} color="var(--color-primary, #2563eb)" style={{ marginRight: '6px' }} />
                    {showEstimator ? 'Thu gọn bộ tính' : 'Mở bộ tính đồ đạc'}
                    {showEstimator ? <ChevronUp size={16} style={{ marginLeft: '4px' }} /> : <ChevronDown size={16} style={{ marginLeft: '4px' }} />}
                  </Button>
                </Inline>

                {showEstimator && (
                  <VolumeEstimator
                    onApplyVolume={handleApplyEstimatorVolume}
                  />
                )}

                <div style={{ maxWidth: '280px' }}>
                  <FormField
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
                      style={{ minHeight: '44px', fontSize: '15px' }}
                    />
                  </FormField>
                </div>
              </Stack>
            </Box>

            {/* Step 3: Location & Accessibility Parameters */}
            <Box surface="default" border radius="md" padding="var(--space-4, 16px)">
              <Stack gap="md">
                <Heading level={3} style={{ fontSize: 'var(--font-size-base, 16px)', margin: 0 }}>
                  Thông tin địa điểm & Tiếp cận hiện trường *
                </Heading>

                {/* Pickup Address Group */}
                <div
                  style={{
                    background: 'var(--color-surface-subtle, #f8fafc)',
                    border: '1px solid var(--color-border, #e2e8f0)',
                    borderRadius: 'var(--radius-md, 8px)',
                    padding: 'var(--space-3, 12px)',
                  }}
                >
                  <Stack gap="sm">
                    <Inline gap="xs" align="center">
                      <MapPin size={16} color="var(--color-primary, #2563eb)" />
                      <Text weight="semibold" style={{ fontSize: 'var(--font-size-sm, 14px)' }}>
                        Địa chỉ đón (Nơi ở cũ)
                      </Text>
                    </Inline>

                    <FormField label="Địa chỉ cụ thể" required error={errors.pickupStreet}>
                      <Input
                        value={pickupStreet}
                        onChange={(e) => setPickupStreet(e.target.value)}
                        placeholder="Số phòng/tầng, tên KTX, số nhà, đường, phường, quận..."
                        required
                        style={{ minHeight: '44px' }}
                      />
                    </FormField>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                        gap: 'var(--space-3, 12px)',
                      }}
                    >
                      <FormField label="Số tầng">
                        <Input
                          value={pickupFloor}
                          onChange={(e) => setPickupFloor(e.target.value)}
                          placeholder="Ví dụ: 3 (hoặc Trệt)"
                          style={{ minHeight: '44px' }}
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
                          style={{ minHeight: '44px', width: '100%' }}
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
                          style={{ minHeight: '44px', width: '100%' }}
                        />
                      </FormField>
                    </div>
                  </Stack>
                </div>

                {/* Dropoff Address Group */}
                <div
                  style={{
                    background: 'var(--color-surface-subtle, #f8fafc)',
                    border: '1px solid var(--color-border, #e2e8f0)',
                    borderRadius: 'var(--radius-md, 8px)',
                    padding: 'var(--space-3, 12px)',
                  }}
                >
                  <Stack gap="sm">
                    <Inline gap="xs" align="center">
                      <MapPin size={16} color="var(--color-success, #10b981)" />
                      <Text weight="semibold" style={{ fontSize: 'var(--font-size-sm, 14px)' }}>
                        Địa chỉ giao (Nơi ở mới)
                      </Text>
                    </Inline>

                    <FormField label="Địa chỉ cụ thể" required error={errors.dropoffStreet}>
                      <Input
                        value={dropoffStreet}
                        onChange={(e) => setDropoffStreet(e.target.value)}
                        placeholder="Số phòng/tầng, số nhà, đường, phường, quận..."
                        required
                        style={{ minHeight: '44px' }}
                      />
                    </FormField>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                        gap: 'var(--space-3, 12px)',
                      }}
                    >
                      <FormField label="Số tầng">
                        <Input
                          value={dropoffFloor}
                          onChange={(e) => setDropoffFloor(e.target.value)}
                          placeholder="Ví dụ: 1 (hoặc Trệt)"
                          style={{ minHeight: '44px' }}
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
                          style={{ minHeight: '44px', width: '100%' }}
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
                          style={{ minHeight: '44px', width: '100%' }}
                        />
                      </FormField>
                    </div>
                  </Stack>
                </div>
              </Stack>
            </Box>

            {/* Step 4: Schedule & Contact Info */}
            <Box surface="default" border radius="md" padding="var(--space-4, 16px)">
              <Stack gap="md">
                <Heading level={3} style={{ fontSize: 'var(--font-size-base, 16px)', margin: 0 }}>
                  Lịch trình & Liên hệ nhận việc *
                </Heading>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: 'var(--space-4, 16px)',
                  }}
                >
                  <FormField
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
                      style={{ minHeight: '44px' }}
                    />
                  </FormField>

                  <FormField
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
                      style={{ minHeight: '44px' }}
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
                    style={{ minHeight: '44px' }}
                  />
                </FormField>
              </Stack>
            </Box>

            {/* Submission Actions */}
            <Box
              surface="default"
              border
              radius="md"
              padding="var(--space-4, 16px)"
              style={{ background: 'var(--color-surface, #ffffff)' }}
            >
              <Inline justify="space-between" align="center" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 12px)' }}>
                  Bằng việc gửi yêu cầu, bạn đồng ý với chính sách phục vụ chuyển trọ sinh viên minh bạch giá.
                </Text>

                <Inline gap="sm">
                  <Button
                    variant="default"
                    htmlType="button"
                    onClick={handleReset}
                    style={{ minHeight: '44px' }}
                  >
                    Làm mới
                  </Button>
                  <Button
                    variant="primary"
                    htmlType="submit"
                    loading={isSubmitting}
                    disabled={isOffline || isSubmitting}
                    style={{ minHeight: '44px', minWidth: '180px' }}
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
