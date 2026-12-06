import { Router, Request, Response } from 'express';
import {
  ApiResponse,
  GeocodeCandidate,
  MapConfigResponse,
  RoutePreviewRequest,
  RoutePreviewResponse,
} from '@student-moving/shared';
import { parseGeoPoint, routingService } from '../services/routing.service';

export const mapRouter = Router();

// GET /api/map/config
mapRouter.get('/config', (_req: Request, res: Response<ApiResponse<MapConfigResponse>>) => {
  res.json({
    success: true,
    data: routingService.getConfig(),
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
    res.status(502).json({
      success: false,
      error: {
        code: 'GEOCODE_UNAVAILABLE',
        message: (error as Error).message || 'Không thể kết nối dịch vụ tìm kiếm bản đồ.',
      },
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
