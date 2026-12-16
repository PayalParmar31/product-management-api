import { Router } from 'express';
import {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  restoreProduct,
  bulkUpdateStatus
} from '../controllers/productController.js';
import { validateCreate, validateUpdate, validateFilters, validateBulkStatusUpdate } from '../validators/productValidator.js';

const router = Router();

router.get('/', validateFilters, getAllProducts);
router.post('/', validateCreate, createProduct);
// /bulk-status MUST come before /:id to avoid :id parameter capturing "bulk-status"
router.patch('/bulk-status', validateBulkStatusUpdate, bulkUpdateStatus);
router.get('/:id', getProductById);
router.patch('/:id', validateUpdate, updateProduct);
router.delete('/:id', deleteProduct);
router.delete('/:id/restore', restoreProduct);

export default router;