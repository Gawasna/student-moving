import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ApiResponse,
  BookingModel,
  DEFAULT_PRICING_CONFIG,
  GeoPoint,
  MapConfigResponse,
  PricingSource,
  RoutePreviewResponse,
} from '@student-moving/shared';
import { Button, Inline, Input, Stack, Text } from '@/design-system';
import {
  Calculator,
  Check,
  CircleDot,
  Edit3,
  Eye,
  EyeOff,
  MapPin,
  Navigation,
  RefreshCw,
  X,
} from 'lucide-react';
import { authService } from '../../../../services/auth.service';
import { mapService } from '../../../../services/map.service';
import { GoongMapCanvas, MapMarkerItem } from '../../../../components/map/GoongMapCanvas';
import styles from './DispatchBigMapView.module.css';

type FilterMode = 'ALL' | 'PENDING_MANUAL' | 'WITH_COORDS';
type PinTarget = 'NONE' | 'PICKUP' | 'DROPOFF';

interface ContextMenuState {
  x: number;
  y: number;
}

const PRICING_LABELS: Record<PricingSource, { label: string; className: string }> = {
  PENDING_MANUAL: { label: 'Chờ tính giá', className: styles.badgePending },
  MAP_ESTIMATE: { label: 'Ước tính từ map', className: styles.badgeMap },
  COORDINATOR_RECALCULATED: { label: 'Đã tính lại', className: styles.badgeMap },
  MANUAL_OVERRIDE: { label: 'Giá thủ công', className: styles.badgeManual },
};

export interface DispatchBigMapViewProps {
  onRefresh?: () => void;
}

export const DispatchBigMapView: React.FC<DispatchBigMapViewProps> = ({ onRefresh }) => {
  const [config, setConfig] = useState<MapConfigResponse>(DEFAULT_PRICING_CONFIG);
  const [bookings, setBookings] = useState<BookingModel[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [showRadius, setShowRadius] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [pinTarget, setPinTarget] = useState<PinTarget>('NONE');
  const [draftPickup, setDraftPickup] = useState<GeoPoint | null>(null);
  const [draftDropoff, setDraftDropoff] = useState<GeoPoint | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<RoutePreviewResponse | null>(null);

  const [manualPrice, setManualPrice] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const token = authService.getStaffSession()?.token;
      const [cfg, res] = await Promise.all([
        mapService.getConfig(),
        fetch('/api/bookings', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
      ]);
      setConfig(cfg);
      const json = (await res.json()) as ApiResponse<BookingModel[]>;
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || 'Không thể tải danh sách đơn đặt lịch.');
      }

      const sorted = [...json.data].sort((a, b) => {
        const aPending = a.pricingSource === 'PENDING_MANUAL' ? 0 : 1;
        const bPending = b.pricingSource === 'PENDING_MANUAL' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      setBookings(sorted);
      if (!selectedId && sorted.length > 0) {
        setSelectedId(sorted[0].id);
      }
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadData();
  }, []);

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedId) ?? null,
    [bookings, selectedId]
  );

  useEffect(() => {
    setPinTarget('NONE');
    setActionMsg(null);
    setSelectedPreview(null);

    if (!selectedBooking) {
      setDraftPickup(null);
      setDraftDropoff(null);
      setManualPrice('');
      setManualNote('');
      return;
    }

    const p =
      selectedBooking.pickupLat != null && selectedBooking.pickupLng != null
        ? { latitude: selectedBooking.pickupLat, longitude: selectedBooking.pickupLng }
        : null;
    const d =
      selectedBooking.dropoffLat != null && selectedBooking.dropoffLng != null
        ? { latitude: selectedBooking.dropoffLat, longitude: selectedBooking.dropoffLng }
        : null;

    setDraftPickup(p);
    setDraftDropoff(d);
    setManualPrice(
      String(selectedBooking.finalPrice ?? selectedBooking.estimatedPrice ?? '')
    );
    setManualNote(selectedBooking.pricingNote ?? '');
  }, [selectedBooking?.id]);

  useEffect(() => {
    if (!draftPickup || !draftDropoff) {
      setSelectedPreview(null);
      return;
    }
    let cancelled = false;
    mapService
      .previewQuote(draftPickup, draftDropoff)
      .then((data) => {
        if (!cancelled) setSelectedPreview(data);
      })
      .catch(() => {
        if (!cancelled) setSelectedPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [draftPickup?.latitude, draftPickup?.longitude, draftDropoff?.latitude, draftDropoff?.longitude]);

  useEffect(() => {
    if (!contextMenu) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target as Node)) {
        setContextMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setContextMenu(null);
      }
    };

    const handleWindowBlur = () => {
      setContextMenu(null);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [contextMenu]);

  useLayoutEffect(() => {
    if (!contextMenu || !mapContainerRef.current || !contextMenuRef.current) return;

    const containerRect = mapContainerRef.current.getBoundingClientRect();
    const menuRect = contextMenuRef.current.getBoundingClientRect();
    const padding = 8;

    const maxX = Math.max(padding, containerRect.width - menuRect.width - padding);
    const maxY = Math.max(padding, containerRect.height - menuRect.height - padding);
    const clampedX = Math.max(padding, Math.min(contextMenu.x, maxX));
    const clampedY = Math.max(padding, Math.min(contextMenu.y, maxY));

    if (clampedX !== contextMenu.x || clampedY !== contextMenu.y) {
      setContextMenu({ x: clampedX, y: clampedY });
    }
  }, [contextMenu]);

  const handleMapContextMenu = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const containerRect = mapContainerRef.current?.getBoundingClientRect();
    if (!containerRect) return;

    const padding = 8;
    const estimatedWidth = 252;
    const estimatedHeight = 210;
    const rawX = event.clientX - containerRect.left;
    const rawY = event.clientY - containerRect.top;

    const clampedX = Math.max(
      padding,
      Math.min(rawX, Math.max(padding, containerRect.width - estimatedWidth - padding))
    );
    const clampedY = Math.max(
      padding,
      Math.min(rawY, Math.max(padding, containerRect.height - estimatedHeight - padding))
    );

    setContextMenu({ x: clampedX, y: clampedY });
  }, []);

  const filteredBookings = useMemo(() => {
    if (filterMode === 'PENDING_MANUAL') {
      return bookings.filter((b) => b.pricingSource === 'PENDING_MANUAL');
    }
    if (filterMode === 'WITH_COORDS') {
      return bookings.filter(
        (b) => b.pickupLat != null && b.pickupLng != null && b.dropoffLat != null && b.dropoffLng != null
      );
    }
    return bookings;
  }, [bookings, filterMode]);

  const markers = useMemo<MapMarkerItem[]>(() => {
    const list: MapMarkerItem[] = [
      {
        id: 'depot',
        point: config.depot,
        label: 'Depot',
        color: '#4f46e5',
        popupText: config.depotLabel,
      },
    ];

    filteredBookings
      .filter((b) => b.id !== selectedId && b.pickupLat != null && b.pickupLng != null)
      .forEach((b) => {
        list.push({
          id: `booking-${b.id}`,
          point: { latitude: b.pickupLat!, longitude: b.pickupLng! },
          label: `#${b.id.slice(0, 4)}`,
          color: '#64748b',
          popupText: `Đơn #${b.id.slice(0, 8)} — ${b.pickupAddress}`,
          onClick: () => setSelectedId(b.id),
        });
      });

    if (draftPickup) {
      list.push({
        id: 'selected-pickup',
        point: draftPickup,
        label: 'Đón',
        color: '#059669',
        popupText: `Điểm đón: ${selectedBooking?.pickupAddress ?? ''}`,
      });
    }
    if (draftDropoff) {
      list.push({
        id: 'selected-dropoff',
        point: draftDropoff,
        label: 'Đến',
        color: '#dc2626',
        popupText: `Điểm đến: ${selectedBooking?.dropoffAddress ?? ''}`,
      });
    }

    return list;
  }, [config, filteredBookings, selectedId, draftPickup, draftDropoff, selectedBooking]);

  const handleRecalculateFromMap = async () => {
    if (!selectedBooking || !draftPickup || !draftDropoff) {
      setActionMsg('Vui lòng ghim đủ cả điểm đón và điểm đến trên bản đồ.');
      return;
    }
    setActionBusy(true);
    setActionMsg(null);
    try {
      const updated = await mapService.updateBookingPricing(selectedBooking.id, {
        mode: 'RECALCULATE',
        pickupLat: draftPickup.latitude,
        pickupLng: draftPickup.longitude,
        dropoffLat: draftDropoff.latitude,
        dropoffLng: draftDropoff.longitude,
      });
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setManualPrice(String(updated.finalPrice ?? updated.estimatedPrice ?? ''));
      setPinTarget('NONE');
      setActionMsg('Đã tính lại khoảng cách và cập nhật giá từ bản đồ.');
      onRefresh?.();
    } catch (err) {
      setActionMsg((err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleManualOverride = async () => {
    if (!selectedBooking) return;
    const priceNum = Number(manualPrice);
    if (!Number.isFinite(priceNum) || priceNum < 0 || manualPrice.trim() === '') {
      setActionMsg('Vui lòng nhập số tiền hợp lệ (>= 0).');
      return;
    }
    setActionBusy(true);
    setActionMsg(null);
    try {
      const updated = await mapService.updateBookingPricing(selectedBooking.id, {
        mode: 'MANUAL_OVERRIDE',
        finalPrice: Math.round(priceNum),
        pricingNote: manualNote.trim() || undefined,
      });
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setActionMsg('Đã lưu giá chốt thủ công.');
      onRefresh?.();
    } catch (err) {
      setActionMsg((err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className={styles.bigMapLayout}>
      <aside className={styles.sidebar} aria-label="Danh sách đơn trên bản đồ điều phối">
        <Inline justify="space-between" align="center">
          <Text weight="semibold" variant="body-sm">
            Đơn đặt lịch ({filteredBookings.length})
          </Text>
          <Button
            variant="secondary"
            size="small"
            loading={isLoading}
            icon={<RefreshCw size={14} aria-hidden="true" />}
            onClick={loadData}
          >
            Tải lại
          </Button>
        </Inline>

        <div className={styles.filterGroup}>
          <Button
            variant={filterMode === 'ALL' ? 'primary' : 'secondary'}
            size="small"
            onClick={() => setFilterMode('ALL')}
          >
            Tất cả
          </Button>
          <Button
            variant={filterMode === 'PENDING_MANUAL' ? 'primary' : 'secondary'}
            size="small"
            onClick={() => setFilterMode('PENDING_MANUAL')}
          >
            Chờ tính giá
          </Button>
          <Button
            variant={filterMode === 'WITH_COORDS' ? 'primary' : 'secondary'}
            size="small"
            onClick={() => setFilterMode('WITH_COORDS')}
          >
            Đã có tọa độ
          </Button>
        </div>

        {loadError && (
          <Text variant="caption" color="secondary">
            {loadError}
          </Text>
        )}

        <div className={styles.bookingList}>
          {filteredBookings.map((b) => {
            const source = b.pricingSource ?? 'PENDING_MANUAL';
            const badge = PRICING_LABELS[source] ?? PRICING_LABELS.PENDING_MANUAL;
            const displayPrice = b.finalPrice ?? b.estimatedPrice;
            const isSelected = b.id === selectedId;

            return (
              <button
                key={b.id}
                type="button"
                className={`${styles.bookingItem} ${isSelected ? styles.bookingItemActive : ''}`.trim()}
                onClick={() => setSelectedId(b.id)}
              >
                <div className={styles.bookingHeader}>
                  <span className={styles.bookingCode}>#{b.id.slice(0, 8)}</span>
                  <span className={`${styles.pricingBadge} ${badge.className}`.trim()}>
                    {badge.label}
                  </span>
                </div>
                <div className={styles.addressLine}>Đón: {b.pickupAddress}</div>
                <div className={styles.addressLine}>Đến: {b.dropoffAddress}</div>
                <div className={styles.priceLine}>
                  {displayPrice != null
                    ? `${displayPrice.toLocaleString('vi-VN')}đ`
                    : 'Chưa có giá'}
                  {b.transitDistanceKm != null ? ` • ${b.transitDistanceKm} km` : ''}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      <section className={styles.mapStage}>
        <div
          ref={mapContainerRef}
          className={styles.bigMapContainer}
          onContextMenu={handleMapContextMenu}
          aria-label="Bản đồ điều phối. Nhấp chuột phải để mở menu công cụ bản đồ."
        >
          <GoongMapCanvas
            center={draftPickup ?? config.depot}
            zoom={12}
            height="100%"
            depot={config.depot}
            freeRadiusKm={config.freeApproachRadiusKm}
            showRadius={showRadius}
            markers={markers}
            approachGeometry={selectedPreview?.approachGeometry ?? null}
            transitGeometry={selectedPreview?.transitGeometry ?? null}
            onMapClick={(pt) => {
              if (pinTarget === 'PICKUP') {
                setDraftPickup(pt);
                setPinTarget('DROPOFF');
              } else if (pinTarget === 'DROPOFF') {
                setDraftDropoff(pt);
                setPinTarget('NONE');
              }
            }}
          />

          {pinTarget !== 'NONE' ? (
            <div className={styles.pinBanner} role="status" aria-live="polite">
              <MapPin size={14} aria-hidden="true" />
              <span>
                {pinTarget === 'PICKUP'
                  ? 'Đang ghim điểm đón — Click trực tiếp lên bản đồ để đặt tọa độ'
                  : 'Đang ghim điểm đến — Click trực tiếp lên bản đồ để đặt tọa độ'}
              </span>
              <button
                type="button"
                className={styles.pinCancelButton}
                onClick={() => setPinTarget('NONE')}
                aria-label="Hủy chế độ ghim tọa độ"
              >
                <X size={13} aria-hidden="true" />
                <span>Hủy</span>
              </button>
            </div>
          ) : (
            <div className={styles.mapHintBadge} aria-hidden="true">
              <CircleDot size={12} />
              <span>Chuột phải vào bản đồ để mở công cụ</span>
            </div>
          )}

          {contextMenu && (
            <div
              ref={contextMenuRef}
              role="menu"
              aria-label="Công cụ bản đồ điều phối"
              className={styles.contextMenu}
              style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
              onContextMenu={(e) => e.preventDefault()}
            >
              <button
                type="button"
                role="menuitem"
                className={`${styles.contextMenuItem} ${showRadius ? styles.contextMenuItemActive : ''}`.trim()}
                onClick={() => {
                  setShowRadius((v) => !v);
                  setContextMenu(null);
                }}
              >
                <span className={styles.contextMenuItemLabel}>
                  {showRadius ? (
                    <EyeOff size={15} aria-hidden="true" />
                  ) : (
                    <Eye size={15} aria-hidden="true" />
                  )}
                  <span>
                    {showRadius
                      ? `Ẩn vòng miễn phí (${config.freeApproachRadiusKm} km)`
                      : `Hiện vòng miễn phí (${config.freeApproachRadiusKm} km)`}
                  </span>
                </span>
                {showRadius && <Check size={14} aria-hidden="true" />}
              </button>

              <div className={styles.contextMenuDivider} role="separator" />

              <button
                type="button"
                role="menuitem"
                disabled={!selectedBooking}
                className={`${styles.contextMenuItem} ${pinTarget === 'PICKUP' ? styles.contextMenuItemActive : ''}`.trim()}
                onClick={() => {
                  if (!selectedBooking) return;
                  setPinTarget((prev) => (prev === 'PICKUP' ? 'NONE' : 'PICKUP'));
                  setContextMenu(null);
                }}
              >
                <span className={styles.contextMenuItemLabel}>
                  <MapPin size={15} aria-hidden="true" />
                  <span>
                    {pinTarget === 'PICKUP' ? 'Tắt ghim điểm đón' : 'Ghim lại điểm đón'}
                  </span>
                </span>
                {pinTarget === 'PICKUP' && <Check size={14} aria-hidden="true" />}
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={!selectedBooking}
                className={`${styles.contextMenuItem} ${pinTarget === 'DROPOFF' ? styles.contextMenuItemActive : ''}`.trim()}
                onClick={() => {
                  if (!selectedBooking) return;
                  setPinTarget((prev) => (prev === 'DROPOFF' ? 'NONE' : 'DROPOFF'));
                  setContextMenu(null);
                }}
              >
                <span className={styles.contextMenuItemLabel}>
                  <Navigation size={15} aria-hidden="true" />
                  <span>
                    {pinTarget === 'DROPOFF' ? 'Tắt ghim điểm đến' : 'Ghim lại điểm đến'}
                  </span>
                </span>
                {pinTarget === 'DROPOFF' && <Check size={14} aria-hidden="true" />}
              </button>

              {pinTarget !== 'NONE' && (
                <button
                  type="button"
                  role="menuitem"
                  className={styles.contextMenuItem}
                  onClick={() => {
                    setPinTarget('NONE');
                    setContextMenu(null);
                  }}
                >
                  <span className={styles.contextMenuItemLabel}>
                    <X size={15} aria-hidden="true" />
                    <span>Hủy chế độ ghim</span>
                  </span>
                </button>
              )}

              <div className={styles.contextMenuDivider} role="separator" />

              <button
                type="button"
                role="menuitem"
                disabled={isLoading}
                className={styles.contextMenuItem}
                onClick={() => {
                  setContextMenu(null);
                  void loadData();
                }}
              >
                <span className={styles.contextMenuItemLabel}>
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>Làm mới dữ liệu bản đồ</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {selectedBooking && (
          <div className={styles.actionPanel}>
            <Stack gap="xs">
              <Inline justify="space-between" align="center" wrap>
                <Text weight="semibold" variant="body-sm">
                  Xử lý tọa độ &amp; giá đơn #{selectedBooking.id.slice(0, 8)}
                </Text>
                <Text variant="caption" color="secondary">
                  {selectedBooking.customer?.displayName} • {selectedBooking.customer?.phone}
                </Text>
              </Inline>

              {actionMsg && (
                <Text variant="caption" color="secondary">
                  {actionMsg}
                </Text>
              )}

              <div className={styles.actionGrid}>
                <div className={styles.actionBox}>
                  <Text weight="semibold" variant="body-sm">
                    1. Tính lại từ tọa độ bản đồ
                  </Text>
                  <Text variant="caption" color="secondary">
                    {selectedPreview
                      ? `Dự kiến: ${selectedPreview.quote.estimatedTotalFee.toLocaleString('vi-VN')}đ (Chặng 1: ${
                          selectedPreview.quote.isWithinFreeRadius
                            ? 'Miễn phí'
                            : `${selectedPreview.quote.approachRouteDistanceKm ?? 0} km`
                        } | Chặng 2: ${selectedPreview.quote.transitRouteDistanceKm} km)`
                      : 'Ghim đủ 2 điểm trên bản đồ để server tìm đường và tính phí.'}
                  </Text>
                  <Button
                    variant="primary"
                    size="small"
                    loading={actionBusy}
                    disabled={!draftPickup || !draftDropoff}
                    icon={<Calculator size={14} aria-hidden="true" />}
                    onClick={handleRecalculateFromMap}
                  >
                    Tính lại phí từ bản đồ
                  </Button>
                </div>

                <div className={styles.actionBox}>
                  <Text weight="semibold" variant="body-sm">
                    2. Nhập giá thủ công (Fallback)
                  </Text>
                  <Input
                    type="number"
                    value={manualPrice}
                    onChange={(e) => setManualPrice(e.target.value)}
                    placeholder="Giá chốt (VNĐ), VD: 320000"
                  />
                  <Input
                    value={manualNote}
                    onChange={(e) => setManualNote(e.target.value)}
                    placeholder="Ghi chú điều chỉnh giá (tùy chọn)"
                  />
                  <Button
                    variant="secondary"
                    size="small"
                    loading={actionBusy}
                    icon={<Edit3 size={14} aria-hidden="true" />}
                    onClick={handleManualOverride}
                  >
                    Lưu giá thủ công
                  </Button>
                </div>
              </div>
            </Stack>
          </div>
        )}
      </section>
    </div>
  );
};
