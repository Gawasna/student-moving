import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PRICING_CONFIG,
  haversineDistanceKm,
  isWithinDaNangBounds,
  type GeocodeCandidate,
  type GeoPoint,
  type RouteAlternative,
} from '@student-moving/shared';
import { Modal } from 'antd';
import { ExternalLink, Maximize2, Navigation, Route, Search, WifiOff } from 'lucide-react';
import { Button, Input } from '@/design-system';
import {
  GoongMapCanvas,
  type MapMarkerItem,
  type MapRouteLineItem,
} from '../../../../../components/map/GoongMapCanvas';
import { mapService } from '../../../../../services/map.service';
import { CopyIconButton } from './CopyIconButton';
import {
  buildGoogleMapsDirectionsUrl,
  formatCoordinatePair,
  parseCoordinatePair,
} from './utilityDrawerHelpers';
import styles from './CoordinatorUtilityDrawer.module.css';

interface MiniCoordMapToolProps {
  isOffline?: boolean;
  onUse?: () => void;
}

type CoordSlot = 'A' | 'B';

const DEFAULT_DEPOT: GeoPoint = DEFAULT_PRICING_CONFIG.depot;

/**
 * Standalone dual-point (A / B) coordinate input, address search, and cached overview/expanded map tool.
 */
export const MiniCoordMapTool: React.FC<MiniCoordMapToolProps> = ({
  isOffline = false,
  onUse,
}) => {
  const [maptilesKey, setMaptilesKey] = useState<string | undefined>(undefined);
  const [depot, setDepot] = useState<GeoPoint>(DEFAULT_DEPOT);

  const [activeSlot, setActiveSlot] = useState<CoordSlot>('A');
  const [pointA, setPointA] = useState<GeoPoint | null>(null);
  const [pointB, setPointB] = useState<GeoPoint | null>(null);
  const [inputA, setInputA] = useState('');
  const [inputB, setInputB] = useState('');
  const [errorA, setErrorA] = useState<string | null>(null);
  const [errorB, setErrorB] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState<GeoPoint>(DEFAULT_DEPOT);
  const [mapZoom, setMapZoom] = useState<number>(12);
  const [expanded, setExpanded] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<GeocodeCandidate[]>([]);

  const [routes, setRoutes] = useState<RouteAlternative[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [findingRoutes, setFindingRoutes] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const expandedFrameRef = useRef<HTMLDivElement>(null);
  const lastRightClickPosRef = useRef<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    point: GeoPoint;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void mapService.getConfig().then((cfg) => {
      if (!active) return;
      setMaptilesKey(cfg.maptilesKey);
      if (cfg.depot) {
        setDepot(cfg.depot);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setContextMenu(null);
      }
    };
    window.addEventListener('pointerdown', handleClose);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [contextMenu]);

  const clearRouteState = () => {
    setRoutes([]);
    setSelectedRouteId(null);
    setRouteError(null);
  };

  const assignPointToSlot = (slot: CoordSlot, nextPoint: GeoPoint) => {
    const formatted = formatCoordinatePair(
      nextPoint.latitude,
      nextPoint.longitude
    );
    if (slot === 'A') {
      setPointA(nextPoint);
      setInputA(formatted);
      setErrorA(null);
    } else {
      setPointB(nextPoint);
      setInputB(formatted);
      setErrorB(null);
    }
    clearRouteState();
    setMapCenter(nextPoint);
    setMapZoom(15);
  };

  const handleSlotTextChange = (slot: CoordSlot, raw: string) => {
    setActiveSlot(slot);
    clearRouteState();
    if (slot === 'A') {
      setInputA(raw);
      setErrorA(null);
      if (!raw.trim()) setPointA(null);
    } else {
      setInputB(raw);
      setErrorB(null);
      if (!raw.trim()) setPointB(null);
    }
  };

  const commitSlotInput = (slot: CoordSlot) => {
    onUse?.();
    const raw = slot === 'A' ? inputA : inputB;
    if (!raw.trim()) {
      if (slot === 'A') {
        setPointA(null);
        setErrorA(null);
      } else {
        setPointB(null);
        setErrorB(null);
      }
      return;
    }

    const parsed = parseCoordinatePair(raw);
    if (!parsed.ok) {
      if (slot === 'A') setErrorA(parsed.error);
      else setErrorB(parsed.error);
      return;
    }

    assignPointToSlot(slot, {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
    });
  };

  const handleMapPick = (clicked: GeoPoint) => {
    onUse?.();
    assignPointToSlot(activeSlot, clicked);
  };

  const handleAddressSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchError('Nhập ít nhất 2 ký tự để tìm địa điểm.');
      setSearchResults([]);
      return;
    }
    onUse?.();
    setSearching(true);
    setSearchError(null);
    try {
      const results = await mapService.geocode(q);
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError('Không tìm thấy địa điểm phù hợp.');
      }
    } catch (err) {
      setSearchError((err as Error).message);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectCandidate = async (candidate: GeocodeCandidate) => {
    onUse?.();
    let resolved = candidate;
    if (
      (resolved.latitude == null || resolved.longitude == null) &&
      resolved.placeId
    ) {
      setSearching(true);
      try {
        resolved = await mapService.getPlaceDetail(resolved.placeId);
      } catch (err) {
        setSearchError((err as Error).message);
        return;
      } finally {
        setSearching(false);
      }
    }

    if (resolved.latitude == null || resolved.longitude == null) {
      setSearchError('Không xác định được tọa độ địa điểm này.');
      return;
    }

    assignPointToSlot(activeSlot, {
      latitude: resolved.latitude,
      longitude: resolved.longitude,
    });
    setSearchQuery(resolved.displayName || searchQuery);
    setSearchResults([]);
    setSearchError(null);
  };

  const handleFindRoutes = async () => {
    onUse?.();
    let resolvedA = pointA;
    let resolvedB = pointB;

    if (!resolvedA && inputA.trim()) {
      const parsedA = parseCoordinatePair(inputA);
      if (!parsedA.ok) {
        setErrorA(parsedA.error);
        return;
      }
      resolvedA = { latitude: parsedA.latitude, longitude: parsedA.longitude };
      setPointA(resolvedA);
      setErrorA(null);
    }

    if (!resolvedB && inputB.trim()) {
      const parsedB = parseCoordinatePair(inputB);
      if (!parsedB.ok) {
        setErrorB(parsedB.error);
        return;
      }
      resolvedB = { latitude: parsedB.latitude, longitude: parsedB.longitude };
      setPointB(resolvedB);
      setErrorB(null);
    }

    if (!resolvedA || !resolvedB) {
      setRouteError('Vui lòng nhập hoặc ghim đủ cả điểm A và điểm B.');
      return;
    }

    if (isOffline) {
      setRouteError('Đang ngoại tuyến — chỉ hiển thị khoảng cách đường chim bay.');
      return;
    }

    setFindingRoutes(true);
    setRouteError(null);
    try {
      const data = await mapService.getDirections(resolvedA, resolvedB);
      setRoutes(data.routes);
      setSelectedRouteId(data.routes[0]?.id ?? null);
      if (data.routes.length === 0) {
        setRouteError('Không tìm được tuyến đường bộ phù hợp giữa A và B.');
      }
    } catch (err) {
      setRoutes([]);
      setSelectedRouteId(null);
      setRouteError((err as Error).message);
    } finally {
      setFindingRoutes(false);
    }
  };

  const markers = useMemo<MapMarkerItem[]>(() => {
    const items: MapMarkerItem[] = [];
    if (pointA) {
      items.push({
        id: 'coord-pin-a',
        point: pointA,
        label: 'A',
        color: '#1677ff',
        popupText: `A: ${formatCoordinatePair(pointA.latitude, pointA.longitude)}`,
      });
    }
    if (pointB) {
      items.push({
        id: 'coord-pin-b',
        point: pointB,
        label: 'B',
        color: '#16a34a',
        popupText: `B: ${formatCoordinatePair(pointB.latitude, pointB.longitude)}`,
      });
    }
    return items;
  }, [pointA, pointB]);

  const routeLines = useMemo<MapRouteLineItem[]>(
    () =>
      routes.map((route, idx) => ({
        id: route.id,
        geometry: route.geometry,
        selected: selectedRouteId ? route.id === selectedRouteId : idx === 0,
      })),
    [routes, selectedRouteId]
  );

  const straightLineKm = useMemo(
    () => (pointA && pointB ? haversineDistanceKm(pointA, pointB) : null),
    [pointA, pointB]
  );

  const googleMapsFallbackUrl = useMemo(
    () => (pointA && pointB ? buildGoogleMapsDirectionsUrl(pointA, pointB) : null),
    [pointA, pointB]
  );

  const activeError = errorA || errorB;
  const outsideDaNang =
    (pointA && !isWithinDaNangBounds(pointA)) ||
    (pointB && !isWithinDaNangBounds(pointB));
  const canFindRoutes =
    (Boolean(pointA) || Boolean(inputA.trim())) &&
    (Boolean(pointB) || Boolean(inputB.trim()));

  const renderRouteSummary = () => {
    if (straightLineKm == null && routes.length === 0 && !routeError) {
      return null;
    }
    return (
      <div className={styles.routeResultPanel} aria-live="polite">
        {routeError && (
          <div className={styles.validationHint} role="alert">
            {routeError}
          </div>
        )}

        {routes.length > 0 && (
          <div className={styles.routeList} role="radiogroup" aria-label="Các tuyến đường tối ưu">
            {routes.map((route, idx) => {
              const isSelected = selectedRouteId ? route.id === selectedRouteId : idx === 0;
              return (
                <button
                  key={route.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`${styles.routeOptionCard} ${
                    isSelected ? styles.routeOptionCardActive : ''
                  }`.trim()}
                  onClick={() => setSelectedRouteId(route.id)}
                >
                  <div className={styles.routeOptionTop}>
                    <span className={styles.routeOptionTitle}>
                      <Route size={13} aria-hidden="true" />
                      <span>{idx === 0 ? 'Tuyến tối ưu' : `Tuyến ${idx + 1}`}</span>
                    </span>
                    <span className={styles.routeOptionMetrics}>
                      {route.distanceKm} km · ~{route.durationMinutes} phút
                    </span>
                  </div>
                  {route.summary && (
                    <div className={styles.routeOptionSummary}>qua {route.summary}</div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {straightLineKm != null && (
          <div className={styles.routeAirDistance}>
            Đường chim bay A → B: <strong>{straightLineKm} km</strong>
          </div>
        )}

        {googleMapsFallbackUrl && (
          <div>
            <a
              href={googleMapsFallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.quickChipBtn}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                textDecoration: 'none',
              }}
              onClick={() => onUse?.()}
            >
              <ExternalLink size={12} aria-hidden="true" />
              <span>
                {routeError || isOffline
                  ? 'Mở Google Maps (fallback)'
                  : 'Mở trên Google Maps'}
              </span>
            </a>
          </div>
        )}
      </div>
    );
  };

  const renderSearchBar = () => (
    <div className={styles.mapSearchWrap}>
      <div style={{ display: 'flex', gap: 6 }}>
        <Input
          size="small"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            if (!e.target.value.trim()) {
              setSearchResults([]);
              setSearchError(null);
            }
          }}
          onPressEnter={() => void handleAddressSearch()}
          placeholder="Tìm địa chỉ..."
          aria-label="Tìm địa chỉ trên bản đồ"
          disabled={isOffline}
        />
        <Button
          size="small"
          variant="secondary"
          onClick={() => void handleAddressSearch()}
          disabled={isOffline || searching}
          aria-label="Tìm địa chỉ"
        >
          <Search size={14} aria-hidden="true" />
        </Button>
      </div>

      {searchError && (
        <div className={styles.validationHint} role="alert">
          {searchError}
        </div>
      )}

      {searchResults.length > 0 && (
        <div className={styles.mapSearchResults} role="listbox" aria-label="Kết quả địa chỉ">
          {searchResults.map((cand, idx) => (
            <button
              key={cand.placeId || `${cand.displayName}-${idx}`}
              type="button"
              className={styles.mapSearchResultBtn}
              onClick={() => void handleSelectCandidate(cand)}
            >
              {cand.displayName}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      <section className={styles.toolCard} aria-label="Tọa độ A và B">
        <div className={styles.fieldLabel}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={`${styles.quickChipBtn} ${
                activeSlot === 'A' ? styles.quickChipBtnActive : ''
              }`.trim()}
              onClick={() => {
                setActiveSlot('A');
                if (pointA) {
                  setMapCenter(pointA);
                  setMapZoom(15);
                }
              }}
              aria-pressed={activeSlot === 'A'}
            >
              A
            </button>
            <Input
              size="small"
              className={`${styles.monoInput} ${
                activeSlot === 'A' ? styles.nativeDateInputActive : ''
              }`.trim()}
              value={inputA}
              onFocus={() => setActiveSlot('A')}
              onChange={(e) => handleSlotTextChange('A', e.target.value)}
              onPressEnter={() => commitSlotInput('A')}
              placeholder="Điểm A (nhập rồi Enter)"
              aria-label="Tọa độ điểm A"
            />
            <CopyIconButton
              text={
                pointA ? formatCoordinatePair(pointA.latitude, pointA.longitude) : ''
              }
              ariaLabel="Sao chép tọa độ A"
              disabled={!pointA || Boolean(errorA)}
            />
          </div>
        </div>

        <div className={styles.fieldLabel}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={`${styles.quickChipBtn} ${
                activeSlot === 'B' ? styles.quickChipBtnActive : ''
              }`.trim()}
              onClick={() => {
                setActiveSlot('B');
                if (pointB) {
                  setMapCenter(pointB);
                  setMapZoom(15);
                }
              }}
              aria-pressed={activeSlot === 'B'}
            >
              B
            </button>
            <Input
              size="small"
              className={`${styles.monoInput} ${
                activeSlot === 'B' ? styles.nativeDateInputActive : ''
              }`.trim()}
              value={inputB}
              onFocus={() => setActiveSlot('B')}
              onChange={(e) => handleSlotTextChange('B', e.target.value)}
              onPressEnter={() => commitSlotInput('B')}
              placeholder="Điểm B (nhập rồi Enter)"
              aria-label="Tọa độ điểm B"
            />
            <CopyIconButton
              text={
                pointB ? formatCoordinatePair(pointB.latitude, pointB.longitude) : ''
              }
              ariaLabel="Sao chép tọa độ B"
              disabled={!pointB || Boolean(errorB)}
            />
          </div>
        </div>

        {renderSearchBar()}

        <div className={styles.inlineActionRow}>
          <Button
            size="small"
            variant="primary"
            loading={findingRoutes}
            disabled={!canFindRoutes || isOffline}
            icon={<Navigation size={13} aria-hidden="true" />}
            onClick={() => void handleFindRoutes()}
          >
            Tìm đường A → B
          </Button>
          {routes.length > 0 && (
            <button
              type="button"
              className={styles.quickChipBtn}
              onClick={clearRouteState}
            >
              Xóa tuyến
            </button>
          )}
        </div>

        {activeError && (
          <div className={styles.validationHint} role="alert">
            {activeError}
          </div>
        )}
        {!activeError && outsideDaNang && (
          <div className={styles.warningHint} role="status">
            Tọa độ nằm ngoài khu vực Đà Nẵng.
          </div>
        )}
        {renderRouteSummary()}
      </section>

      <section className={styles.toolCard} aria-label="Bản đồ">
        {isOffline ? (
          <div
            className={styles.resultBox}
            style={{ justifyContent: 'flex-start', gap: 8 }}
          >
            <WifiOff size={16} aria-hidden="true" />
            <span className={styles.resultSubText}>
              Đang ngoại tuyến. Vẫn có thể nhập và kiểm tra tọa độ A, B ở trên.
            </span>
          </div>
        ) : (
          <div className={styles.mapFrame}>
            <button
              type="button"
              className={styles.mapExpandBtn}
              onClick={() => setExpanded(true)}
              aria-label="Mở rộng bản đồ"
              title="Mở rộng bản đồ"
            >
              <Maximize2 size={14} aria-hidden="true" />
            </button>
            <GoongMapCanvas
              center={mapCenter}
              zoom={mapZoom}
              focusZoom={15}
              height="210px"
              maptilesKey={maptilesKey}
              depot={depot}
              markers={markers}
              routeLines={routeLines}
              onSelectRoute={(routeId) => setSelectedRouteId(routeId)}
              onMapClick={handleMapPick}
              onOutOfBoundsClick={handleMapPick}
            />
          </div>
        )}
      </section>

      <Modal
        open={expanded && !isOffline}
        onCancel={() => setExpanded(false)}
        footer={null}
        width="min(1040px, 94vw)"
        centered
        destroyOnHidden
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span>Bản đồ tọa độ</span>
            <button
              type="button"
              className={`${styles.quickChipBtn} ${
                activeSlot === 'A' ? styles.quickChipBtnActive : ''
              }`.trim()}
              onClick={() => setActiveSlot('A')}
            >
              A: {pointA ? formatCoordinatePair(pointA.latitude, pointA.longitude) : 'Chưa chọn'}
            </button>
            <button
              type="button"
              className={`${styles.quickChipBtn} ${
                activeSlot === 'B' ? styles.quickChipBtnActive : ''
              }`.trim()}
              onClick={() => setActiveSlot('B')}
            >
              B: {pointB ? formatCoordinatePair(pointB.latitude, pointB.longitude) : 'Chưa chọn'}
            </button>
            <Button
              size="small"
              variant="primary"
              loading={findingRoutes}
              disabled={!canFindRoutes || isOffline}
              icon={<Navigation size={13} aria-hidden="true" />}
              onClick={() => void handleFindRoutes()}
            >
              Tìm đường
            </Button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {renderSearchBar()}
          {renderRouteSummary()}
          <div
            ref={expandedFrameRef}
            className={styles.mapFrame}
            onContextMenuCapture={(event) => {
              const rect = expandedFrameRef.current?.getBoundingClientRect();
              if (!rect) return;
              const rawX = event.clientX - rect.left;
              const rawY = event.clientY - rect.top;
              lastRightClickPosRef.current = {
                x: Math.min(Math.max(8, rawX), Math.max(8, rect.width - 190)),
                y: Math.min(Math.max(8, rawY), Math.max(8, rect.height - 110)),
              };
            }}
          >
            <GoongMapCanvas
              center={mapCenter}
              zoom={mapZoom}
              focusZoom={15}
              height="70vh"
              maptilesKey={maptilesKey}
              depot={depot}
              showRadius
              markers={markers}
              routeLines={routeLines}
              onSelectRoute={(routeId) => setSelectedRouteId(routeId)}
              onMapClick={handleMapPick}
              onOutOfBoundsClick={handleMapPick}
              onRightClick={(point) => {
                const pos = lastRightClickPosRef.current ?? { x: 16, y: 16 };
                setContextMenu({ x: pos.x, y: pos.y, point });
              }}
            />

            {contextMenu && (
              <div
                className={styles.mapContextMenu}
                style={{ left: contextMenu.x, top: contextMenu.y }}
                role="menu"
                aria-label="Gán tọa độ"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className={`${styles.mapContextHeader} ${styles.monoInput}`}>
                  {formatCoordinatePair(
                    contextMenu.point.latitude,
                    contextMenu.point.longitude
                  )}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.mapContextItem}
                  onClick={() => {
                    onUse?.();
                    setActiveSlot('A');
                    assignPointToSlot('A', contextMenu.point);
                    setContextMenu(null);
                  }}
                >
                  Gán tọa độ cho A
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.mapContextItem}
                  onClick={() => {
                    onUse?.();
                    setActiveSlot('B');
                    assignPointToSlot('B', contextMenu.point);
                    setContextMenu(null);
                  }}
                >
                  Gán tọa độ cho B
                </button>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
};
