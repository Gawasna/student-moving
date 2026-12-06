import React, { useEffect, useRef, useState } from 'react';
import '@goongmaps/goong-js/dist/goong-js.css';
import { GeoPoint } from '@student-moving/shared';
import { Text } from '@/design-system';

export interface MapMarkerItem {
  id: string;
  point: GeoPoint;
  label: string;
  color: string;
  popupText?: string;
  onClick?: () => void;
}

export interface GoongMapCanvasProps {
  center: GeoPoint;
  zoom?: number;
  height?: string;
  depot: GeoPoint;
  freeRadiusKm?: number;
  showRadius?: boolean;
  markers?: MapMarkerItem[];
  approachGeometry?: [number, number][] | null;
  transitGeometry?: [number, number][] | null;
  onMapClick?: (point: GeoPoint) => void;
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
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [coords],
        },
        properties: {},
      },
    ],
  };
}

function createLineGeoJson(points: [number, number][] | null | undefined) {
  return {
    type: 'FeatureCollection',
    features:
      points && points.length >= 2
        ? [
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                // GeoJSON uses [lng, lat]
                coordinates: points.map(([lat, lng]) => [lng, lat]),
              },
              properties: {},
            },
          ]
        : [],
  };
}

function buildMarkerElement(color: string, label: string, clickable: boolean): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'center';
  wrapper.style.cursor = clickable ? 'pointer' : 'default';

  const pill = document.createElement('div');
  pill.textContent = label;
  pill.style.background = color;
  pill.style.color = '#ffffff';
  pill.style.fontSize = '11px';
  pill.style.fontWeight = '700';
  pill.style.padding = '2px 7px';
  pill.style.borderRadius = '999px';
  pill.style.border = '2px solid #ffffff';
  pill.style.boxShadow = '0 2px 6px rgba(0,0,0,0.28)';
  pill.style.whiteSpace = 'nowrap';

  const dot = document.createElement('div');
  dot.style.width = '10px';
  dot.style.height = '10px';
  dot.style.background = color;
  dot.style.border = '2px solid #ffffff';
  dot.style.borderRadius = '50%';
  dot.style.marginTop = '2px';
  dot.style.boxShadow = '0 1px 4px rgba(0,0,0,0.3)';

  wrapper.appendChild(pill);
  wrapper.appendChild(dot);
  return wrapper;
}

export const GoongMapCanvas: React.FC<GoongMapCanvasProps> = ({
  center,
  zoom = 12.5,
  height = '320px',
  depot,
  freeRadiusKm = 5,
  showRadius = true,
  markers = [],
  approachGeometry = null,
  transitGeometry = null,
  onMapClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const goongModuleRef = useRef<any>(null);
  const markerInstancesRef = useRef<Array<{ remove: () => void }>>([]);
  const onMapClickRef = useRef(onMapClick);
  const [styleReady, setStyleReady] = useState(false);

  onMapClickRef.current = onMapClick;

  const maptilesKey = (import.meta.env?.VITE_GOONG_MAPTILES_KEY || '').trim();
  const hasValidKey =
    Boolean(maptilesKey) && maptilesKey !== 'your_goong_maptiles_key';

  // Initialize Goong Map instance lazily on browser only
  useEffect(() => {
    if (!hasValidKey || !containerRef.current || typeof window === 'undefined') return;

    let cancelled = false;
    let mapInstance: any = null;

    const handleClick = (e: unknown) => {
      const evt = e as { lngLat?: { lat: number; lng: number } };
      if (!evt?.lngLat || !onMapClickRef.current) return;
      onMapClickRef.current({
        latitude: Number(evt.lngLat.lat.toFixed(6)),
        longitude: Number(evt.lngLat.lng.toFixed(6)),
      });
    };

    import('@goongmaps/goong-js').then((mod) => {
      if (cancelled || !containerRef.current) return;
      const goongjs = mod.default ?? mod;
      goongModuleRef.current = goongjs;

      goongjs.accessToken = maptilesKey;
      mapInstance = new goongjs.Map({
        container: containerRef.current,
        style: `https://tiles.goong.io/assets/goong_map_web.json?api_key=${encodeURIComponent(maptilesKey)}`,
        center: [center.longitude, center.latitude],
        zoom,
      });

      mapInstance.on('load', () => {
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

        setStyleReady(true);
        mapInstance.resize();
      });

      mapInstance.on('click', handleClick);
      mapRef.current = mapInstance;
    });

    return () => {
      cancelled = true;
      setStyleReady(false);
      if (mapInstance) {
        mapInstance.off('click', handleClick);
        markerInstancesRef.current.forEach((m) => m.remove());
        markerInstancesRef.current = [];
        mapInstance.remove();
      }
      mapRef.current = null;
    };
  }, [hasValidKey, maptilesKey]);

  // Recenter smoothly when center changes
  useEffect(() => {
    if (!mapRef.current || !styleReady) return;
    mapRef.current.flyTo({ center: [center.longitude, center.latitude] });
  }, [center.latitude, center.longitude, styleReady]);

  // Update GeoJSON radius & polylines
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
  }, [depot, freeRadiusKm, showRadius, approachGeometry, transitGeometry, styleReady]);

  // Sync markers
  useEffect(() => {
    const map = mapRef.current;
    const goongjs = goongModuleRef.current;
    if (!map || !goongjs || !styleReady) return;

    markerInstancesRef.current.forEach((m) => m.remove());
    markerInstancesRef.current = [];

    markers.forEach((item) => {
      const el = buildMarkerElement(item.color, item.label, Boolean(item.onClick));
      if (item.onClick) {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          item.onClick?.();
        });
      }

      const marker = new goongjs.Marker({ element: el })
        .setLngLat([item.point.longitude, item.point.latitude]);

      if (item.popupText) {
        const popup = new goongjs.Popup({ offset: 18 }).setText(item.popupText);
        marker.setPopup(popup);
      }

      marker.addTo(map);
      markerInstancesRef.current.push(marker);
    });
  }, [markers, styleReady]);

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
