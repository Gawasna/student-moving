import React, { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PRICING_CONFIG,
  GeocodeCandidate,
  GeoPoint,
  MapConfigResponse,
  RoutePreviewResponse,
} from '@student-moving/shared';
import { Button, Inline, Input, Stack, Text } from '@/design-system';
import { MapPin, Navigation, Search, XCircle } from 'lucide-react';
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

  useEffect(() => {
    let mounted = true;
    mapService.getConfig().then((cfg) => {
      if (mounted) setConfig(cfg);
    });
    return () => {
      mounted = false;
    };
  }, []);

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
    if (pinMode === 'pickup') {
      onChangePickup(point);
      setPinMode('dropoff');
    } else {
      onChangeDropoff(point);
    }
    setFocusPoint(point);
  };

  const handleSearch = async () => {
    if (searchQuery.trim().length < 2) {
      setSearchError('Nhập ít nhất 2 ký tự để tìm địa điểm.');
      return;
    }
    setIsSearching(true);
    setSearchError(null);
    try {
      const results = await mapService.geocode(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError(
          'Không tìm thấy địa điểm khớp. Bạn có thể click trực tiếp lên bản đồ hoặc nhập tay địa chỉ bên dưới.'
        );
      }
    } catch (err) {
      setSearchError((err as Error).message);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectCandidate = (candidate: GeocodeCandidate) => {
    const point: GeoPoint = {
      latitude: candidate.latitude,
      longitude: candidate.longitude,
    };
    if (pinMode === 'pickup') {
      onChangePickup(point, candidate.displayName);
      setPinMode('dropoff');
    } else {
      onChangeDropoff(point, candidate.displayName);
    }
    setFocusPoint(point);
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
        label: 'Depot',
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

          {(pickup || dropoff) && (
            <Button
              variant="secondary"
              size="small"
              htmlType="button"
              icon={<XCircle size={14} aria-hidden="true" />}
              onClick={handleClearPins}
            >
              Xóa ghim (chỉ nhập chữ)
            </Button>
          )}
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
                ? 'Tìm địa điểm đón trên bản đồ (VD: KTX Khu A Thủ Đức)...'
                : 'Tìm địa điểm đến trên bản đồ (VD: Võ Văn Ngân Thủ Đức)...'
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
                key={`${item.latitude}-${item.longitude}-${idx}`}
                type="button"
                className={styles.searchResultItem}
                onClick={() => handleSelectCandidate(item)}
              >
                {item.displayName}
              </button>
            ))}
          </div>
        )}

        <GoongMapCanvas
          center={mapCenter}
          zoom={13}
          height="320px"
          depot={config.depot}
          freeRadiusKm={config.freeApproachRadiusKm}
          showRadius
          markers={markers}
          approachGeometry={preview?.approachGeometry ?? null}
          transitGeometry={preview?.transitGeometry ?? null}
          onMapClick={handleMapClick}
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
            Click chọn trên bản đồ hoặc tìm địa điểm để xem lộ trình và chi phí tham khảo. Nếu không tìm được vị trí chính xác, bạn có thể nhập tay địa chỉ ở bên dưới — điều phối viên sẽ tính phí lại sau.
          </Text>
        )}
      </Stack>
    </div>
  );
};
