import React, { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PRICING_CONFIG,
  GeocodeCandidate,
  GeoPoint,
  isWithinDaNangBounds,
  MapConfigResponse,
  RoutePreviewResponse,
} from '@student-moving/shared';
import { Button, Inline, Input, Stack, Text } from '@/design-system';
import { Map as MapIcon, MapPin, Navigation, Search, XCircle } from 'lucide-react';
import { mapService } from '../../services/map.service';
import { GoongMapCanvas, MapMarkerItem } from './GoongMapCanvas';
import styles from './BookingRouteMap.module.css';

export interface BookingRouteMapProps {
  pickup: GeoPoint | null;
  dropoff: GeoPoint | null;
  onChangePickup: (point: GeoPoint | null, addressLabel?: string) => void;
  onChangeDropoff: (point: GeoPoint | null, addressLabel?: string) => void;
  onPreviewChange?: (preview: RoutePreviewResponse | null) => void;
}

type PinMode = 'pickup' | 'dropoff';

const formatVnd = (amount: number): string =>
  `${amount.toLocaleString('vi-VN')}đ`;

export const BookingRouteMap: React.FC<BookingRouteMapProps> = ({
  pickup,
  dropoff,
  onChangePickup,
  onChangeDropoff,
  onPreviewChange,
}) => {
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [config, setConfig] = useState<MapConfigResponse>(DEFAULT_PRICING_CONFIG);
  const [pinMode, setPinMode] = useState<PinMode>('pickup');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeCandidate[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [preview, setPreview] = useState<RoutePreviewResponse | null>(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [focusPoint, setFocusPoint] = useState<GeoPoint | null>(null);
  const [focusZoom, setFocusZoom] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!isMapOpen) return;
    let mounted = true;
    mapService.getConfig().then((cfg) => {
      if (mounted) setConfig(cfg);
    });
    return () => {
      mounted = false;
    };
  }, [isMapOpen]);

  useEffect(() => {
    if (!pickup || !dropoff) {
      setPreview(null);
      setQuoteError(null);
      onPreviewChange?.(null);
      return;
    }

    let cancelled = false;
    setIsQuoting(true);
    setQuoteError(null);

    mapService
      .previewQuote(pickup, dropoff)
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        onPreviewChange?.(data);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setPreview(null);
        setQuoteError(err.message);
        onPreviewChange?.(null);
      })
      .finally(() => {
        if (!cancelled) setIsQuoting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pickup?.latitude, pickup?.longitude, dropoff?.latitude, dropoff?.longitude]);

  const handleMapClick = (point: GeoPoint) => {
    if (!isWithinDaNangBounds(point)) {
      setQuoteError('Dịch vụ hiện chỉ phục vụ trong phạm vi TP. Đà Nẵng.');
      return;
    }
    setQuoteError(null);
    const targetMode = pinMode;
    if (targetMode === 'pickup') {
      onChangePickup(point);
      setPinMode('dropoff');
    } else {
      onChangeDropoff(point);
    }
    setFocusPoint(point);

    void mapService.reverseGeocode(point).then((displayName) => {
      if (!displayName) return;
      if (targetMode === 'pickup') {
        onChangePickup(point, displayName);
      } else {
        onChangeDropoff(point, displayName);
      }
    });
  };

  const handleSearch = async () => {
    if (searchQuery.trim().length < 2) {
      setSearchError('Nhập ít nhất 2 ký tự để tìm địa điểm tại Đà Nẵng.');
      return;
    }
    setIsSearching(true);
    setSearchError(null);
    try {
      const results = await mapService.geocode(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError(
          'Không tìm thấy địa điểm phù hợp trong khu vực Đà Nẵng. Bạn có thể click trực tiếp lên bản đồ hoặc nhập tay địa chỉ bên dưới.'
        );
      }
    } catch (err) {
      setSearchError((err as Error).message);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectCandidate = async (candidate: GeocodeCandidate) => {
    let resolved = candidate;
    if (
      (resolved.latitude == null || resolved.longitude == null) &&
      resolved.placeId
    ) {
      setIsSearching(true);
      setSearchError(null);
      try {
        resolved = await mapService.getPlaceDetail(resolved.placeId);
      } catch (err) {
        setSearchError((err as Error).message);
        return;
      } finally {
        setIsSearching(false);
      }
    }

    if (resolved.latitude == null || resolved.longitude == null) {
      setSearchError('Không xác định được tọa độ địa điểm này.');
      return;
    }

    const point: GeoPoint = {
      latitude: resolved.latitude,
      longitude: resolved.longitude,
    };
    if (!isWithinDaNangBounds(point)) {
      setSearchError('Địa điểm này nằm ngoài khu vực phục vụ TP. Đà Nẵng.');
      return;
    }
    const label = resolved.displayName || candidate.displayName;
    if (pinMode === 'pickup') {
      onChangePickup(point, label);
      setPinMode('dropoff');
    } else {
      onChangeDropoff(point, label);
    }
    setFocusPoint(point);
    setFocusZoom(15.5);
    setSearchResults([]);
  };

  const handleClearPins = () => {
    onChangePickup(null);
    onChangeDropoff(null);
    setPreview(null);
    setQuoteError(null);
    onPreviewChange?.(null);
  };

  const markers = useMemo<MapMarkerItem[]>(() => {
    const list: MapMarkerItem[] = [
      {
        id: 'depot',
        point: config.depot,
        label: 'Depot Đà Nẵng',
        color: '#4f46e5',
        popupText: `${config.depotLabel} — Miễn phí điều xe trong bán kính ${config.freeApproachRadiusKm} km`,
      },
    ];
    if (pickup) {
      list.push({
        id: 'pickup',
        point: pickup,
        label: 'Đón',
        color: '#059669',
        popupText: 'Điểm đón (Nơi ở cũ)',
      });
    }
    if (dropoff) {
      list.push({
        id: 'dropoff',
        point: dropoff,
        label: 'Đến',
        color: '#dc2626',
        popupText: 'Điểm đến (Nơi ở mới)',
      });
    }
    return list;
  }, [config, pickup, dropoff]);

  const mapCenter = focusPoint ?? pickup ?? config.depot;

  if (!isMapOpen) {
    return (
      <div className={styles.mapCard}>
        <Stack gap="sm">
          <Inline justify="space-between" align="center" wrap>
            <div>
              <Text weight="semibold" variant="body-sm">
                Bản đồ khu vực TP. Đà Nẵng (Ước tính quãng đường &amp; chi phí)
              </Text>
              <Text variant="caption" color="secondary">
                {config.depotLabel} • Miễn phí điều xe bán kính {config.freeApproachRadiusKm} km
                {preview ? ` • Đã tính: ${formatVnd(preview.quote.estimatedTotalFee)}` : ''}
              </Text>
            </div>

            <Button
              variant="primary"
              size="small"
              htmlType="button"
              icon={<MapIcon size={14} aria-hidden="true" />}
              onClick={() => setIsMapOpen(true)}
            >
              {pickup || dropoff ? 'Mở lại bản đồ Đà Nẵng' : 'Chọn trên bản đồ'}
            </Button>
          </Inline>

          <div
            style={{
              padding: '18px 16px',
              borderRadius: 8,
              border: '1px dashed #cbd5e1',
              background:
                'linear-gradient(135deg, rgba(79,70,229,0.06) 0%, rgba(5,150,105,0.06) 100%)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <Text variant="body-sm" weight="medium">
              Khu vực phục vụ: Nội thành &amp; các quận/huyện TP. Đà Nẵng
            </Text>
            <Text variant="caption" color="secondary">
              Bấm &ldquo;Chọn trên bản đồ&rdquo; để ghim điểm đón/trả và xem dự toán chi phí, hoặc bỏ qua để điền địa chỉ chữ bên dưới (điều phối viên sẽ xác nhận giá sau).
            </Text>
          </div>
        </Stack>
      </div>
    );
  }

  return (
    <div className={styles.mapCard}>
      <Stack gap="xs">
        <div className={styles.toolbar}>
          <div className={styles.modeGroup}>
            <Button
              variant={pinMode === 'pickup' ? 'primary' : 'secondary'}
              size="small"
              htmlType="button"
              icon={<MapPin size={14} aria-hidden="true" />}
              onClick={() => setPinMode('pickup')}
            >
              1. Ghim điểm đón {pickup ? '(Đã chọn)' : ''}
            </Button>
            <Button
              variant={pinMode === 'dropoff' ? 'primary' : 'secondary'}
              size="small"
              htmlType="button"
              icon={<Navigation size={14} aria-hidden="true" />}
              onClick={() => setPinMode('dropoff')}
            >
              2. Ghim điểm đến {dropoff ? '(Đã chọn)' : ''}
            </Button>
          </div>

          <Inline gap="xs">
            {(pickup || dropoff) && (
              <Button
                variant="secondary"
                size="small"
                htmlType="button"
                icon={<XCircle size={14} aria-hidden="true" />}
                onClick={handleClearPins}
              >
                Xóa ghim
              </Button>
            )}
            <Button
              variant="secondary"
              size="small"
              htmlType="button"
              onClick={() => setIsMapOpen(false)}
            >
              Thu gọn bản đồ
            </Button>
          </Inline>
        </div>

        <div className={styles.searchRow}>
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSearch();
              }
            }}
            placeholder={
              pinMode === 'pickup'
                ? 'Tìm địa điểm đón tại Đà Nẵng (VD: KTX Khu Tây, Liên Chiểu)...'
                : 'Tìm địa điểm đến tại Đà Nẵng (VD: Nguyễn Văn Linh, Hải Châu)...'
            }
          />
          <Button
            variant="secondary"
            htmlType="button"
            loading={isSearching}
            icon={<Search size={14} aria-hidden="true" />}
            onClick={handleSearch}
          >
            Tìm
          </Button>
        </div>

        {searchError && (
          <Text variant="caption" color="secondary">
            {searchError}
          </Text>
        )}

        {searchResults.length > 0 && (
          <div className={styles.searchResults} role="listbox" aria-label="Kết quả tìm kiếm địa điểm">
            {searchResults.map((item, idx) => (
              <button
                key={`${item.placeId ?? idx}-${item.latitude ?? ''}-${item.longitude ?? ''}`}
                type="button"
                className={styles.searchResultItem}
                onClick={() => void handleSelectCandidate(item)}
              >
                {item.displayName}
              </button>
            ))}
          </div>
        )}

        <GoongMapCanvas
          center={mapCenter}
          zoom={12.8}
          focusZoom={focusZoom}
          height="320px"
          maptilesKey={config.maptilesKey}
          depot={config.depot}
          freeRadiusKm={config.freeApproachRadiusKm}
          showRadius
          markers={markers}
          approachGeometry={preview?.approachGeometry ?? null}
          transitGeometry={preview?.transitGeometry ?? null}
          onMapClick={handleMapClick}
          onOutOfBoundsClick={() =>
            setQuoteError('Vị trí bạn chọn nằm ngoài phạm vi phục vụ TP. Đà Nẵng.')
          }
        />

        {isQuoting && (
          <Text variant="caption" color="secondary">
            Đang tìm đường và tính khoảng cách trên bản đồ...
          </Text>
        )}

        {quoteError && (
          <div className={styles.fallbackAlert} role="status">
            {quoteError}
          </div>
        )}

        {preview && (
          <div className={styles.quotePanel}>
            <Inline justify="space-between" align="center" wrap>
              <Text weight="semibold" variant="body-sm">
                Dự toán chi phí di chuyển (Tham khảo từ bản đồ)
              </Text>
              <Text weight="semibold" variant="body">
                {formatVnd(preview.quote.estimatedTotalFee)}
              </Text>
            </Inline>

            <div className={styles.quoteGrid}>
              <div className={styles.quoteMetric}>
                <span className={styles.quoteLabel}>
                  Chặng 1 (Depot → Điểm đón, bán kính {preview.quote.approachAirDistanceKm} km)
                </span>
                <span className={styles.quoteValue}>
                  {preview.quote.isWithinFreeRadius
                    ? `Miễn phí (≤ ${config.freeApproachRadiusKm} km)`
                    : `${preview.quote.approachRouteDistanceKm ?? 0} km (${formatVnd(preview.quote.approachFee)})`}
                </span>
              </div>
              <div className={styles.quoteMetric}>
                <span className={styles.quoteLabel}>
                  Chặng 2 (Điểm đón → Điểm đến)
                </span>
                <span className={styles.quoteValue}>
                  {preview.quote.transitRouteDistanceKm} km ({formatVnd(preview.quote.transitFee)})
                </span>
              </div>
            </div>
          </div>
        )}

        {!preview && !isQuoting && !quoteError && (
          <Text variant="caption" color="secondary">
            Click chọn trên bản đồ Đà Nẵng hoặc tìm địa điểm để xem lộ trình và chi phí tham khảo.
          </Text>
        )}
      </Stack>
    </div>
  );
};
