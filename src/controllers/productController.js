import { productStore } from '../models/product.js';
import { catchAsync } from '../middleware/catchAsync.js';

function createResponse(success, data = null, error = null) {
  return { success, data, error };
}

function sendResponse(res, statusCode, success, data = null, error = null) {
  return res.status(statusCode).json(createResponse(success, data, error));
}

async function getAllProducts(req, res, next) {
  const filters = {
    category: req.query.category,
    status: req.query.status,
    minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
    maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
    inStock: req.query.inStock !== undefined ? req.query.inStock === 'true' : undefined,
    search: req.query.search
  };

  Object.keys(filters).forEach(key => filters[key] === undefined && delete filters[key]);

  const products = productStore.findAll(filters);
  return sendResponse(res, 200, true, products);
}

async function getProductById(req, res, next) {
  const { id } = req.params;
  const product = productStore.findById(id);

  if (!product) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  return sendResponse(res, 200, true, product);
}

async function createProduct(req, res, next) {
  const product = productStore.create(req.body);
  return sendResponse(res, 201, true, product);
}

async function updateProduct(req, res, next) {
  const { id } = req.params;
  const updatedProduct = productStore.update(id, req.body);

  if (!updatedProduct) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  return sendResponse(res, 200, true, updatedProduct);
}

async function deleteProduct(req, res, next) {
  const { id } = req.params;
  const deleted = productStore.delete(id);

  if (!deleted) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  return sendResponse(res, 200, true, { message: 'Product deleted successfully' });
}

async function restoreProduct(req, res, next) {
  const { id } = req.params;
  const restored = productStore.restore(id);

  if (!restored) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  const product = productStore.findById(id);
  return sendResponse(res, 200, true, product);
}

export const getAllProductsHandler = catchAsync(getAllProducts);
export const getProductByIdHandler = catchAsync(getProductById);
export const createProductHandler = catchAsync(createProduct);
export const updateProductHandler = catchAsync(updateProduct);
export const deleteProductHandler = catchAsync(deleteProduct);
export const restoreProductHandler = catchAsync(restoreProduct);

export {
  getAllProductsHandler as getAllProducts,
  getProductByIdHandler as getProductById,
  createProductHandler as createProduct,
  updateProductHandler as updateProduct,
  deleteProductHandler as deleteProduct,
  restoreProductHandler as restoreProduct
};