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
import { validateCreate, validateUpdate, validateFilters, validateBulkStatusUpdate, validateBulkImport } from '../validators/productValidator.js';

const router = Router();

router.get('/', validateFilters, getAllProducts);
router.post('/', validateCreate, createProduct);
// /bulk and /bulk-status MUST come before /:id to avoid :id parameter capturing them
router.post('/bulk', validateBulkImport, createBulk);
router.patch('/bulk-status', validateBulkStatusUpdate, bulkUpdateStatus);
router.get('/:id', getProductById);
router.patch('/:id', validateUpdate, updateProduct);
router.delete('/:id', deleteProduct);
router.delete('/:id/restore', restoreProduct);

export default router;