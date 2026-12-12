import { Router, Response } from 'express';
import { ApiResponse, ItemInspectionModel, ItemModel } from '@student-moving/shared';
import { authenticateToken, AuthenticatedRequest, requireRoles } from '../middlewares/auth.middleware';
import { logClassifiedError, sendRouteError } from '../middlewares/errorHandler';
import {
  JobMutationError,
  deleteJobItem,
  updateJobItem,
  upsertItemInspection,
} from '../services/job-mutation.service';

export const itemRouter = Router();

itemRouter.use(authenticateToken);
itemRouter.use(requireRoles('staff', 'coordinator'));

function handleItemError(res: Response, error: unknown, fallbackCode: string): void {
  if (error instanceof JobMutationError) {
    logClassifiedError(res.req, res, error, error.statusCode);
    res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }
  sendRouteError(res.req, res, error, fallbackCode);
}

// PATCH /api/items/:id
itemRouter.patch('/:id', async (req: AuthenticatedRequest, res: Response<ApiResponse<ItemModel>>) => {
  try {
    const item = await updateJobItem(req.params.id, req.user!, req.body);
    res.json({ success: true, data: item });
  } catch (error) {
    handleItemError(res, error, 'UPDATE_ITEM_FAILED');
  }
});

// DELETE /api/items/:id
itemRouter.delete('/:id', async (req: AuthenticatedRequest, res: Response<ApiResponse<{ deleted: boolean }>>) => {
  try {
    await deleteJobItem(req.params.id, req.user!);
    res.json({ success: true, data: { deleted: true } });
  } catch (error) {
    handleItemError(res, error, 'DELETE_ITEM_FAILED');
  }
});

// POST /api/items/:id/inspections
itemRouter.post(
  '/:id/inspections',
  async (req: AuthenticatedRequest, res: Response<ApiResponse<ItemInspectionModel>>) => {
    try {
      const inspection = await upsertItemInspection(req.params.id, req.user!, req.body);
      res.status(201).json({ success: true, data: inspection });
    } catch (error) {
      handleItemError(res, error, 'CREATE_INSPECTION_FAILED');
    }
  }
);
