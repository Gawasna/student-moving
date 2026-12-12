import { Router, Request, Response } from 'express';
import {
  ApiResponse,
  DirectionsRequest,
  DirectionsResponse,
  GeocodeCandidate,
  MapConfigResponse,
  RoutePreviewRequest,
  RoutePreviewResponse,
} from '@student-moving/shared';
import {
  DailyQuotaExceededError,
  OutOfServiceAreaError,
  parseGeoPoint,
  routingService,
} from '../services/routing.service';

export const mapRouter = Router();

// GET /api/map/config
mapRouter.get('/config', (_req: Request, res: Response<ApiResponse<MapConfigResponse>>) => {
  const maptilesKey = process.env.VITE_GOONG_MAPTILES_KEY?.trim();
  res.json({
    success: true,
    data: {
      ...routingService.getConfig(),
      ...(maptilesKey && maptilesKey !== 'your_goong_maptiles_key'
        ? { maptilesKey }
        : {}),
    },
  });
});

// GET /api/map/quota
mapRouter.get('/quota', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: routingService.getQuotaStatus(),
  });
});

// GET /api/map/geocode?q=...
mapRouter.get('/geocode', async (req: Request, res: Response<ApiResponse<GeocodeCandidate[]>>) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Từ khóa tìm kiếm địa chỉ cần ít nhất 2 ký tự.',
      },
    });
    return;
  }

  try {
    const results = await routingService.geocode(q);
    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    if (error instanceof DailyQuotaExceededError) {
      res.status(429).json({
        success: false,
        error: { code: 'QUOTA_EXCEEDED', message: error.message },
      });
      return;
    }
    res.status(502).json({
      success: false,
      error: {
        code: 'GEOCODE_UNAVAILABLE',
        message: (error as Error).message || 'Không thể kết nối dịch vụ tìm kiếm bản đồ.',
      },
    });
  }
});

// GET /api/map/place-detail?placeId=...
mapRouter.get('/place-detail', async (req: Request, res: Response<ApiResponse<GeocodeCandidate>>) => {
  const placeId = typeof req.query.placeId === 'string' ? req.query.placeId.trim() : '';
  if (!placeId) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Thiếu tham số placeId.',
      },
    });
    return;
  }

  try {
    const detail = await routingService.getPlaceDetail(placeId);
    res.json({
      success: true,
      data: detail,
    });
  } catch (error) {
    if (error instanceof OutOfServiceAreaError) {
      res.status(400).json({
        success: false,
        error: { code: 'OUT_OF_SERVICE_AREA', message: error.message },
      });
      return;
    }
    if (error instanceof DailyQuotaExceededError) {
      res.status(429).json({
        success: false,
        error: { code: 'QUOTA_EXCEEDED', message: error.message },
      });
      return;
    }
    res.status(502).json({
      success: false,
      error: {
        code: 'PLACE_DETAIL_UNAVAILABLE',
        message: (error as Error).message || 'Không lấy được tọa độ chi tiết của địa điểm.',
      },
    });
  }
});

// GET /api/map/reverse?lat=...&lng=...
mapRouter.get('/reverse', async (req: Request, res: Response<ApiResponse<{ displayName: string | null }>>) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const point = parseGeoPoint(lat, lng);

  if (!point) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Tọa độ lat/lng không hợp lệ.',
      },
    });
    return;
  }

  try {
    const displayName = await routingService.reverseGeocode(point);
    res.json({
      success: true,
      data: { displayName },
    });
  } catch (error) {
    if (error instanceof OutOfServiceAreaError) {
      res.status(400).json({
        success: false,
        error: { code: 'OUT_OF_SERVICE_AREA', message: error.message },
      });
      return;
    }
    res.json({
      success: true,
      data: { displayName: null },
    });
  }
});

// POST /api/map/quote
mapRouter.post('/quote', async (req: Request, res: Response<ApiResponse<RoutePreviewResponse>>) => {
  const body = (req.body || {}) as Partial<RoutePreviewRequest>;
  const pickup = parseGeoPoint(body.pickup?.latitude, body.pickup?.longitude);
  const dropoff = parseGeoPoint(body.dropoff?.latitude, body.dropoff?.longitude);

  if (!pickup || !dropoff) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng cung cấp tọa độ hợp lệ cho cả điểm đón và điểm đến.',
      },
    });
    return;
  }

  try {
    const preview = await routingService.previewRouteAndQuote(pickup, dropoff);
    res.json({
      success: true,
      data: preview,
    });
  } catch (error) {
    if (error instanceof OutOfServiceAreaError) {
      res.status(400).json({
        success: false,
        error: {
          code: 'OUT_OF_SERVICE_AREA',
          message: error.message,
        },
      });
      return;
    }
    if (error instanceof DailyQuotaExceededError) {
      res.status(429).json({
        success: false,
        error: {
          code: 'QUOTA_EXCEEDED',
          message: error.message,
        },
      });
      return;
    }
    res.status(502).json({
      success: false,
      error: {
        code: 'ROUTING_UNAVAILABLE',
        message:
          (error as Error).message ||
          'Không thể tính tuyến đường lúc này. Bạn vẫn có thể tiếp tục đặt lịch bằng địa chỉ chữ.',
      },
    });
  }
});

// POST /api/map/directions
mapRouter.post('/directions', async (req: Request, res: Response<ApiResponse<DirectionsResponse>>) => {
  const body = (req.body || {}) as Partial<DirectionsRequest>;
  const origin = parseGeoPoint(body.origin?.latitude, body.origin?.longitude);
  const destination = parseGeoPoint(body.destination?.latitude, body.destination?.longitude);

  if (!origin || !destination) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng cung cấp tọa độ hợp lệ cho cả điểm A và điểm B.',
      },
    });
    return;
  }

  try {
    const directions = await routingService.getDirections(origin, destination);
    res.json({
      success: true,
      data: directions,
    });
  } catch (error) {
    if (error instanceof OutOfServiceAreaError) {
      res.status(400).json({
        success: false,
        error: {
          code: 'OUT_OF_SERVICE_AREA',
          message: error.message,
        },
      });
      return;
    }
    if (error instanceof DailyQuotaExceededError) {
      res.status(429).json({
        success: false,
        error: {
          code: 'QUOTA_EXCEEDED',
          message: error.message,
        },
      });
      return;
    }
    res.status(502).json({
      success: false,
      error: {
        code: 'ROUTING_UNAVAILABLE',
        message:
          (error as Error).message ||
          'Không thể tìm tuyến đường giữa 2 điểm lúc này.',
      },
    });
  }
});
