import {
  ApiResponse,
  BookingModel,
  DEFAULT_PRICING_CONFIG,
  DirectionsResponse,
  GeocodeCandidate,
  GeoPoint,
  MapConfigResponse,
  RoutePreviewResponse,
  UpdateBookingPricingRequest,
} from '@student-moving/shared';
import { authFetch } from './http';
import { resolveApiPath } from './api-url';

export const mapService = {
  async getConfig(): Promise<MapConfigResponse> {
    try {
      const res = await fetch(resolveApiPath('/api/map/config'));
      const json = (await res.json()) as ApiResponse<MapConfigResponse>;
      if (res.ok && json.success && json.data) {
        return json.data;
      }
    } catch {
      // Fallback to shared default config when offline or unavailable
    }
    return DEFAULT_PRICING_CONFIG;
  },

  async geocode(query: string): Promise<GeocodeCandidate[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];
    const res = await fetch(resolveApiPath(`/api/map/geocode?q=${encodeURIComponent(trimmed)}`));
    const json = (await res.json()) as ApiResponse<GeocodeCandidate[]>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(json.error?.message || 'Không thể tìm kiếm địa chỉ trên bản đồ.');
    }
    return json.data;
  },

  async getPlaceDetail(placeId: string): Promise<GeocodeCandidate> {
    const res = await fetch(resolveApiPath(`/api/map/place-detail?placeId=${encodeURIComponent(placeId)}`));
    const json = (await res.json()) as ApiResponse<GeocodeCandidate>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(json.error?.message || 'Không thể lấy tọa độ địa điểm đã chọn.');
    }
    return json.data;
  },

  async reverseGeocode(point: GeoPoint): Promise<string | null> {
    try {
      const res = await fetch(
        resolveApiPath(`/api/map/reverse?lat=${encodeURIComponent(point.latitude)}&lng=${encodeURIComponent(point.longitude)}`)
      );
      const json = (await res.json()) as ApiResponse<{ displayName: string | null }>;
      if (res.ok && json.success && json.data?.displayName) {
        return json.data.displayName;
      }
    } catch {
      // Best-effort reverse geocode; caller falls back to coordinate label if null
    }
    return null;
  },

  async previewQuote(
    pickup: GeoPoint,
    dropoff: GeoPoint
  ): Promise<RoutePreviewResponse> {
    const res = await fetch(resolveApiPath('/api/map/quote'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pickup, dropoff }),
    });
    const json = (await res.json()) as ApiResponse<RoutePreviewResponse>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(
        json.error?.message ||
          'Không thể tính tuyến đường lúc này. Bạn vẫn có thể tiếp tục đặt lịch bằng địa chỉ chữ.'
      );
    }
    return json.data;
  },

  async getDirections(
    origin: GeoPoint,
    destination: GeoPoint
  ): Promise<DirectionsResponse> {
    const res = await fetch(resolveApiPath('/api/map/directions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin, destination }),
    });
    const json = (await res.json()) as ApiResponse<DirectionsResponse>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(
        json.error?.message || 'Không thể tìm tuyến đường giữa 2 điểm lúc này.'
      );
    }
    return json.data;
  },

  async updateBookingPricing(
    bookingId: string,
    payload: UpdateBookingPricingRequest
  ): Promise<BookingModel> {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/pricing`, {
      actor: 'staff',
      init: {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      },
    });
    const json = (await res.json()) as ApiResponse<BookingModel>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(json.error?.message || 'Không thể cập nhật giá đơn hàng.');
    }
    return json.data;
  },
};
