import React, { useEffect, useRef, useState } from 'react';
import {
  DANANG_BOUNDS,
  GeoPoint,
  isWithinDaNangBounds,
} from '@student-moving/shared';
import { Text } from '@/design-system';
import danangBoundary from './danang-boundary.json';

export interface MapMarkerItem {
  id: string;
  point: GeoPoint;
  label: string;
  color: string;
  popupText?: string;
  onClick?: () => void;
}

export interface MapRouteLineItem {
  id: string;
  geometry: [number, number][];
  selected?: boolean;
}

export interface GoongMapCanvasProps {
  center: GeoPoint;
  zoom?: number;
  focusZoom?: number;
  height?: string;
  maptilesKey?: string;
  depot: GeoPoint;
  freeRadiusKm?: number;
  showRadius?: boolean;
  markers?: MapMarkerItem[];
  showDepotMarker?: boolean;
  approachGeometry?: [number, number][] | null;
  transitGeometry?: [number, number][] | null;
  routeLines?: MapRouteLineItem[];
  onSelectRoute?: (routeId: string) => void;
  onMapClick?: (point: GeoPoint) => void;
  onOutOfBoundsClick?: (point: GeoPoint) => void;
  onCursorChange?: (
    info: { point: GeoPoint; zoom: number; x: number; y: number } | null
  ) => void;
  onRightClick?: (point: GeoPoint) => void;
}

function createCircleGeoJson(center: GeoPoint, radiusKm: number, steps = 64) {
  const coords: [number, number][] = [];
  const earthRadiusKm = 6371;
  const latRad = (center.latitude * Math.PI) / 180;

  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    const dLat = (radiusKm / earthRadiusKm) * Math.cos(angle);
    const dLng =
      (radiusKm / (earthRadiusKm * Math.cos(latRad))) * Math.sin(angle);
    coords.push([
      center.longitude + (dLng * 180) / Math.PI,
      center.latitude + (dLat * 180) / Math.PI,
    ]);
  }

  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        geometry: {
          type: 'Polygon' as const,
          coordinates: [coords],
        },
        properties: {},
      },
    ],
  };
}

function createLineGeoJson(points: [number, number][] | null | undefined) {
  return {
    type: 'FeatureCollection' as const,
    features:
      points && points.length >= 2
        ? [
            {
              type: 'Feature' as const,
              geometry: {
                type: 'LineString' as const,
                // GeoJSON uses [lng, lat]
                coordinates: points.map(([lat, lng]) => [lng, lat]),
              },
              properties: {},
            },
          ]
        : [],
  };
}

function createRouteLinesGeoJson(items: MapRouteLineItem[]) {
  return {
    type: 'FeatureCollection' as const,
    features: items
      .filter((item) => item.geometry && item.geometry.length >= 2)
      .map((item) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'LineString' as const,
          coordinates: item.geometry.map(([lat, lng]) => [lng, lat]),
        },
        properties: {
          routeId: item.id,
        },
      })),
  };
}

function buildDepotMarkerElement(
  label: string,
  color = '#4f46e5',
  clickable = false
): { el: HTMLElement; anchor: 'center' } {
  const wrapper = document.createElement('div');
  wrapper.title = label;
  wrapper.style.width = '28px';
  wrapper.style.height = '28px';
  wrapper.style.borderRadius = '8px';
  wrapper.style.background = color;
  wrapper.style.border = '2px solid #ffffff';
  wrapper.style.boxShadow = '0 2px 6px rgba(15, 23, 42, 0.35)';
  wrapper.style.display = 'flex';
  wrapper.style.alignItems = 'center';
  wrapper.style.justifyContent = 'center';
  wrapper.style.cursor = clickable ? 'pointer' : 'default';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', '#ffffff');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const roof = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  roof.setAttribute('d', 'M3 10L12 3l9 7v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10z');
  const door = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  door.setAttribute('d', 'M9 22V14h6v8');

  svg.appendChild(roof);
  svg.appendChild(door);
  wrapper.appendChild(svg);

  return { el: wrapper, anchor: 'center' };
}

function buildMarkerElement(
  color: string,
  label: string,
  clickable: boolean,
  id?: string
): { el: HTMLElement; anchor: 'center' | 'bottom' } {
  if (id === 'depot') {
    return buildDepotMarkerElement(label, color || '#4f46e5', clickable);
  }
  const wrapper = document.createElement('div');
  wrapper.title = label;
  wrapper.style.cursor = clickable ? 'pointer' : 'default';

  // Compact dot pin for background order markers so dense clusters stay readable
  if (clickable && label.startsWith('#')) {
    wrapper.style.width = '14px';
    wrapper.style.height = '14px';
    wrapper.style.borderRadius = '50%';
    wrapper.style.background = color;
    wrapper.style.border = '2px solid #ffffff';
    wrapper.style.boxShadow = '0 1px 4px rgba(15, 23, 42, 0.35)';
    return { el: wrapper, anchor: 'center' };
  }

  // Standard teardrop map pin SVG for primary points (Depot, Pickup, Dropoff, Search)
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'center';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '28');
  svg.setAttribute('height', '36');
  svg.setAttribute('viewBox', '0 0 28 36');
  svg.style.filter = 'drop-shadow(0 2px 4px rgba(15, 23, 42, 0.32))';

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute(
    'd',
    'M14 1C6.82 1 1 6.82 1 14c0 9.75 13 21 13 21s13-11.25 13-21C27 6.82 21.18 1 14 1z'
  );
  path.setAttribute('fill', color);
  path.setAttribute('stroke', '#ffffff');
  path.setAttribute('stroke-width', '2');

  const innerCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  innerCircle.setAttribute('cx', '14');
  innerCircle.setAttribute('cy', '14');
  innerCircle.setAttribute('r', '5');
  innerCircle.setAttribute('fill', '#ffffff');

  svg.appendChild(path);
  svg.appendChild(innerCircle);
  wrapper.appendChild(svg);

  return { el: wrapper, anchor: 'bottom' };
}

export const GoongMapCanvas: React.FC<GoongMapCanvasProps> = ({
  center,
  zoom = 12.5,
  focusZoom,
  height = '320px',
  maptilesKey: propMaptilesKey,
  depot,
  freeRadiusKm = 5,
  showRadius = true,
  markers = [],
  showDepotMarker = true,
  approachGeometry = null,
  transitGeometry = null,
  routeLines = [],
  onSelectRoute,
  onMapClick,
  onOutOfBoundsClick,
  onCursorChange,
  onRightClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const mapLibreRef = useRef<any>(null);
  const markerInstancesRef = useRef<Array<{ remove: () => void }>>([]);
  const onSelectRouteRef = useRef(onSelectRoute);
  const onMapClickRef = useRef(onMapClick);
  const onOutOfBoundsClickRef = useRef(onOutOfBoundsClick);
  const onCursorChangeRef = useRef(onCursorChange);
  const onRightClickRef = useRef(onRightClick);
  const [styleReady, setStyleReady] = useState(false);

  onSelectRouteRef.current = onSelectRoute;
  onMapClickRef.current = onMapClick;
  onOutOfBoundsClickRef.current = onOutOfBoundsClick;
  onCursorChangeRef.current = onCursorChange;
  onRightClickRef.current = onRightClick;

  const maptilesKey = (
    propMaptilesKey ||
    import.meta.env?.VITE_GOONG_MAPTILES_KEY ||
    ''
  ).trim();
  const hasValidKey =
    Boolean(maptilesKey) && maptilesKey !== 'your_goong_maptiles_key';

  useEffect(() => {
    if (!hasValidKey || !containerRef.current || typeof window === 'undefined') return;

    let cancelled = false;
    let mapInstance: any = null;

    const handleClick = (e: {
      lngLat?: { lat: number; lng: number };
      point?: { x: number; y: number };
    }) => {
      if (mapInstance && e?.point && onSelectRouteRef.current) {
        const hitLayers = ['alt-routes-unselected-layer', 'alt-routes-selected-layer'].filter(
          (layerId) => Boolean(mapInstance.getLayer(layerId))
        );
        if (hitLayers.length > 0) {
          const features = mapInstance.queryRenderedFeatures(e.point, { layers: hitLayers });
          const clickedRouteId = features?.[0]?.properties?.routeId;
          if (typeof clickedRouteId === 'string' && clickedRouteId) {
            onSelectRouteRef.current(clickedRouteId);
            return;
          }
        }
      }

      if (!e?.lngLat) return;
      const point: GeoPoint = {
        latitude: Number(e.lngLat.lat.toFixed(6)),
        longitude: Number(e.lngLat.lng.toFixed(6)),
      };

      if (!isWithinDaNangBounds(point)) {
        onOutOfBoundsClickRef.current?.(point);
        return;
      }

      onMapClickRef.current?.(point);
    };

    const handleMouseMove = (e: {
      lngLat?: { lat: number; lng: number };
      point?: { x: number; y: number };
    }) => {
      if (!e?.lngLat || !e?.point || !mapInstance || !onCursorChangeRef.current) return;
      onCursorChangeRef.current({
        point: {
          latitude: e.lngLat.lat,
          longitude: e.lngLat.lng,
        },
        zoom: mapInstance.getZoom(),
        x: e.point.x,
        y: e.point.y,
      });
    };

    const handleMouseLeave = () => {
      onCursorChangeRef.current?.(null);
    };

    const handleContextMenu = (e: { lngLat?: { lat: number; lng: number } }) => {
      if (!e?.lngLat || !onRightClickRef.current) return;
      onRightClickRef.current({
        latitude: Number(e.lngLat.lat.toFixed(6)),
        longitude: Number(e.lngLat.lng.toFixed(6)),
      });
    };

    Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ]).then(([mod]) => {
      if (cancelled || !containerRef.current) return;
      const maplibregl = mod;
      mapLibreRef.current = maplibregl;

      const PAN_PADDING = 0.18;
      mapInstance = new maplibregl.Map({
        container: containerRef.current,
        style: `https://tiles.goong.io/assets/goong_map_web.json?api_key=${encodeURIComponent(maptilesKey)}`,
        center: [center.longitude, center.latitude],
        zoom,
        minZoom: 9.5,
        maxBounds: [
          [DANANG_BOUNDS.minLng - PAN_PADDING, DANANG_BOUNDS.minLat - PAN_PADDING],
          [DANANG_BOUNDS.maxLng + PAN_PADDING, DANANG_BOUNDS.maxLat + PAN_PADDING],
        ],
      });

      mapInstance.on('load', () => {
        mapInstance.addSource('danang-bounds-source', {
          type: 'geojson',
          data: danangBoundary,
        });
        mapInstance.addLayer({
          id: 'danang-bounds-fill',
          type: 'fill',
          source: 'danang-bounds-source',
          paint: {
            'fill-color': '#dc2626',
            'fill-opacity': 0.03,
          },
        });
        mapInstance.addLayer({
          id: 'danang-bounds-outline',
          type: 'line',
          source: 'danang-bounds-source',
          paint: {
            'line-color': '#dc2626',
            'line-width': 3,
            'line-opacity': 0.85,
          },
        });

        mapInstance.addSource('free-radius-source', {
          type: 'geojson',
          data: createCircleGeoJson(depot, freeRadiusKm),
        });
        mapInstance.addLayer({
          id: 'free-radius-fill',
          type: 'fill',
          source: 'free-radius-source',
          paint: {
            'fill-color': '#4f46e5',
            'fill-opacity': 0.08,
          },
        });
        mapInstance.addLayer({
          id: 'free-radius-outline',
          type: 'line',
          source: 'free-radius-source',
          paint: {
            'line-color': '#4f46e5',
            'line-width': 2,
            'line-dasharray': [4, 3],
          },
        });

        mapInstance.addSource('approach-route-source', {
          type: 'geojson',
          data: createLineGeoJson(null),
        });
        mapInstance.addLayer({
          id: 'approach-route-layer',
          type: 'line',
          source: 'approach-route-source',
          paint: {
            'line-color': '#4f46e5',
            'line-width': 4,
            'line-dasharray': [3, 2],
          },
        });

        mapInstance.addSource('transit-route-source', {
          type: 'geojson',
          data: createLineGeoJson(null),
        });
        mapInstance.addLayer({
          id: 'transit-route-layer',
          type: 'line',
          source: 'transit-route-source',
          paint: {
            'line-color': '#059669',
            'line-width': 5,
          },
        });

        mapInstance.addSource('alt-routes-unselected-source', {
          type: 'geojson',
          data: createRouteLinesGeoJson([]),
        });
        mapInstance.addLayer({
          id: 'alt-routes-unselected-layer',
          type: 'line',
          source: 'alt-routes-unselected-source',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#94a3b8',
            'line-width': 5,
            'line-opacity': 0.8,
          },
        });

        mapInstance.addSource('alt-routes-selected-source', {
          type: 'geojson',
          data: createRouteLinesGeoJson([]),
        });
        mapInstance.addLayer({
          id: 'alt-routes-selected-casing-layer',
          type: 'line',
          source: 'alt-routes-selected-source',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#1d4ed8',
            'line-width': 8,
            'line-opacity': 0.9,
          },
        });
        mapInstance.addLayer({
          id: 'alt-routes-selected-layer',
          type: 'line',
          source: 'alt-routes-selected-source',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#3b82f6',
            'line-width': 5,
          },
        });

        mapInstance.on('mouseenter', 'alt-routes-unselected-layer', () => {
          if (onSelectRouteRef.current) {
            mapInstance.getCanvas().style.cursor = 'pointer';
          }
        });
        mapInstance.on('mouseleave', 'alt-routes-unselected-layer', () => {
          mapInstance.getCanvas().style.cursor = '';
        });

        setStyleReady(true);
        mapInstance.resize();
      });

      mapInstance.on('click', handleClick);
      mapInstance.on('mousemove', handleMouseMove);
      mapInstance.on('mouseout', handleMouseLeave);
      mapInstance.on('contextmenu', handleContextMenu);
      mapRef.current = mapInstance;
    });

    return () => {
      cancelled = true;
      setStyleReady(false);
      if (mapInstance) {
        mapInstance.off('click', handleClick);
        mapInstance.off('mousemove', handleMouseMove);
        mapInstance.off('mouseout', handleMouseLeave);
        mapInstance.off('contextmenu', handleContextMenu);
        markerInstancesRef.current.forEach((m) => m.remove());
        markerInstancesRef.current = [];
        mapInstance.remove();
      }
      mapRef.current = null;
    };
  }, [hasValidKey, maptilesKey]);

  useEffect(() => {
    if (!mapRef.current || !styleReady) return;
    mapRef.current.flyTo({
      center: [center.longitude, center.latitude],
      ...(focusZoom != null ? { zoom: focusZoom } : {}),
    });
  }, [center.latitude, center.longitude, focusZoom, styleReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;

    const radiusSource = map.getSource('free-radius-source');
    if (radiusSource) {
      radiusSource.setData(
        showRadius
          ? createCircleGeoJson(depot, freeRadiusKm)
          : { type: 'FeatureCollection', features: [] }
      );
    }

    const approachSource = map.getSource('approach-route-source');
    if (approachSource) {
      approachSource.setData(createLineGeoJson(approachGeometry));
    }

    const transitSource = map.getSource('transit-route-source');
    if (transitSource) {
      transitSource.setData(createLineGeoJson(transitGeometry));
    }

    const unselectedRoutes = routeLines.filter((r) => !r.selected);
    const selectedRoutes = routeLines.filter((r) => r.selected);

    const altUnselectedSource = map.getSource('alt-routes-unselected-source');
    if (altUnselectedSource) {
      altUnselectedSource.setData(createRouteLinesGeoJson(unselectedRoutes));
    }

    const altSelectedSource = map.getSource('alt-routes-selected-source');
    if (altSelectedSource) {
      altSelectedSource.setData(createRouteLinesGeoJson(selectedRoutes));
    }
  }, [depot, freeRadiusKm, showRadius, approachGeometry, transitGeometry, routeLines, styleReady]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = mapLibreRef.current;
    if (!map || !maplibregl || !styleReady) return;

    markerInstancesRef.current.forEach((m) => m.remove());
    markerInstancesRef.current = [];

    const hasExplicitDepot = markers.some((m) => m.id === 'depot');
    const resolvedMarkers: MapMarkerItem[] =
      showDepotMarker && !hasExplicitDepot
        ? [
            {
              id: 'depot',
              point: depot,
              label: 'Depot',
              color: '#4f46e5',
              popupText: 'Kho điều phối (Depot)',
            },
            ...markers,
          ]
        : markers;

    resolvedMarkers.forEach((item) => {
      const { el, anchor } = buildMarkerElement(
        item.color,
        item.label,
        Boolean(item.onClick),
        item.id
      );
      if (item.onClick) {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          item.onClick?.();
        });
      }

      const marker = new maplibregl.Marker({ element: el, anchor }).setLngLat([
        item.point.longitude,
        item.point.latitude,
      ]);

      if (item.popupText) {
        const popup = new maplibregl.Popup({
          offset: anchor === 'bottom' ? 32 : 10,
        }).setText(item.popupText);
        marker.setPopup(popup);
      }

      marker.addTo(map);
      markerInstancesRef.current.push(marker);
    });
  }, [markers, depot, showDepotMarker, styleReady]);

  if (!hasValidKey) {
    return (
      <div
        style={{
          height,
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          textAlign: 'center',
          background: '#f8fafc',
          border: '1px dashed #94a3b8',
          borderRadius: 8,
          gap: 6,
        }}
      >
        <Text weight="semibold" variant="body-sm">
          Chưa cấu hình Goong Map Tiles Key (VITE_GOONG_MAPTILES_KEY)
        </Text>
        <Text variant="caption" color="secondary">
          Thêm VITE_GOONG_MAPTILES_KEY và GOONG_API_KEY vào file .env rồi khởi động lại Vite/Server để hiển thị bản đồ Goong.
        </Text>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ height, width: '100%', borderRadius: 8, overflow: 'hidden' }}
    />
  );
};
