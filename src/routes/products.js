import { Router } from 'express';
import {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  restoreProduct,
  bulkUpdateStatus,
  createBulk
} from '../controllers/productController.js';
import { validateCreate, validateUpdate, validateFilters, validateBulkStatusUpdate, validateBulkImport, validateIdParam } from '../validators/productValidator.js';

const router = Router();

router.get('/', validateFilters, getAllProducts);
router.post('/', validateCreate, createProduct);
// /bulk and /bulk-status MUST come before /:id to avoid :id parameter capturing them
router.post('/bulk', validateBulkImport, createBulk);
router.patch('/bulk-status', validateBulkStatusUpdate, bulkUpdateStatus);
router.get('/:id', validateIdParam, getProductById);
router.patch('/:id', validateUpdate, updateProduct);
router.delete('/:id', validateIdParam, deleteProduct);
router.delete('/:id/restore', validateIdParam, restoreProduct);

export default router;