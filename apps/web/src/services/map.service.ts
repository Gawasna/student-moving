import {
  ApiResponse,
  BookingModel,
  DEFAULT_PRICING_CONFIG,
  GeocodeCandidate,
  GeoPoint,
  MapConfigResponse,
  RoutePreviewResponse,
  UpdateBookingPricingRequest,
} from '@student-moving/shared';
import { authService } from './auth.service';

export const mapService = {
  async getConfig(): Promise<MapConfigResponse> {
    try {
      const res = await fetch('/api/map/config');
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
    const res = await fetch(`/api/map/geocode?q=${encodeURIComponent(trimmed)}`);
    const json = (await res.json()) as ApiResponse<GeocodeCandidate[]>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(json.error?.message || 'Không thể tìm kiếm địa chỉ trên bản đồ.');
    }
    return json.data;
  },

  async previewQuote(
    pickup: GeoPoint,
    dropoff: GeoPoint
  ): Promise<RoutePreviewResponse> {
    const res = await fetch('/api/map/quote', {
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

  async updateBookingPricing(
    bookingId: string,
    payload: UpdateBookingPricingRequest
  ): Promise<BookingModel> {
    const token = authService.getStaffSession()?.token;
    const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/pricing`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as ApiResponse<BookingModel>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(json.error?.message || 'Không thể cập nhật giá đơn hàng.');
    }
    return json.data;
  },
};
