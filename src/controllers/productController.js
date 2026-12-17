/**
 * Product Controller
 *
 * Express route handlers for the Product Management API.
 * Provides CRUD operations, bulk operations, filtering, and soft-archive/restore
 * functionality for product resources.
 *
 * All handlers are wrapped with `catchAsync` to automatically forward errors
 * to the centralized error handling middleware.
 *
 * @module controllers/productController
 * @requires ../models/product.js - In-memory product store (productStore)
 * @requires ../middleware/catchAsync.js - Async error wrapper (catchAsync)
 *
 * @typedef {import("express").Request} Request
 * @typedef {import("express").Response} Response
 * @typedef {import("express").NextFunction} NextFunction
 * @typedef {import("express").RequestHandler} RequestHandler
 *
 * @exports {RequestHandler} getAllProducts - GET /products (with filtering)
 * @exports {RequestHandler} getProductById - GET /products/:id
 * @exports {RequestHandler} createProduct - POST /products
 * @exports {RequestHandler} updateProduct - PATCH /products/:id
 * @exports {RequestHandler} deleteProduct - DELETE /products/:id (soft-archive)
 * @exports {RequestHandler} restoreProduct - POST /products/:id/restore
 * @exports {RequestHandler} bulkUpdateStatus - PATCH /products/bulk-status
 * @exports {RequestHandler} createBulk - POST /products/bulk (atomic batch)
 */

import { productStore } from '../models/product.js';
import { catchAsync } from '../middleware/catchAsync.js';

function createResponse(success, data = null, error = null) {
  return { success, data, error };
}

function sendResponse(res, statusCode, success, data = null, error = null) {
  return res.status(statusCode).json(createResponse(success, data, error));
}

/**
 * GET /products - Retrieve all products with optional filtering
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.query - Query parameters
 * @param {string} [req.query.category] - Filter by category
 * @param {string} [req.query.status] - Filter by status
 * @param {string|number} [req.query.minPrice] - Minimum price (inclusive)
 * @param {string|number} [req.query.maxPrice] - Maximum price (inclusive)
 * @param {string|boolean} [req.query.inStock] - Filter by stock availability ('true' or 'false')
 * @param {string} [req.query.search] - Case-insensitive search across name, SKU, description
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with 200 and array of products
 * @throws {Error} Passed to next() for error handling middleware
 */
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

/**
 * GET /products/:id - Retrieve a single product by ID
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.params - Route parameters
 * @param {string} req.params.id - Product UUID
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with:
 *   - 200: Product found (returns product object)
 *   - 404: Product not found or soft-archived
 * @throws {Error} Passed to next() for error handling middleware
 */
async function getProductById(req, res, next) {
  const { id } = req.params;
  const product = productStore.findById(id);

  if (!product) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  return sendResponse(res, 200, true, product);
}

/**
 * POST /products - Create a new product
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.body - Product data (validated by model)
 * @param {string} req.body.name - Product name (required)
 * @param {string} req.body.sku - Unique SKU (required)
 * @param {string} [req.body.description] - Optional description
 * @param {string} [req.body.category='other'] - Product category
 * @param {number} req.body.price - Price in dollars (required, positive)
 * @param {number} [req.body.stock=0] - Initial stock quantity
 * @param {string} [req.body.status='active'] - Product status
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with:
 *   - 201: Product created successfully (returns created product)
 *   - 400: Validation failed (returns error details)
 *   - 409: SKU already exists (conflict)
 * @throws {Error} Passed to next() for error handling middleware
 */
async function createProduct(req, res, next) {
  const product = productStore.create(req.body);
  return sendResponse(res, 201, true, product);
}

/**
 * PUT /products/:id - Update an existing product
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.params - Route parameters
 * @param {string} req.params.id - Product UUID
 * @param {Object} req.body - Partial product data to update
 * @param {string} [req.body.name] - Product name
 * @param {string} [req.body.sku] - SKU (must remain unique if changed)
 * @param {string} [req.body.description] - Description
 * @param {string} [req.body.category] - Category
 * @param {number} [req.body.price] - Price
 * @param {number} [req.body.stock] - Stock quantity
 * @param {string} [req.body.status] - Status
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with:
 *   - 200: Product updated successfully (returns updated product)
 *   - 400: Validation failed (returns error details)
 *   - 404: Product not found or soft-archived
 *   - 409: SKU conflict (new SKU already exists)
 * @throws {Error} Passed to next() for error handling middleware
 */
async function updateProduct(req, res, next) {
  const { id } = req.params;
  const updatedProduct = productStore.update(id, req.body);

  if (!updatedProduct) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  return sendResponse(res, 200, true, updatedProduct);
}

/**
 * DELETE /products/:id - Soft-archive a product
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.params - Route parameters
 * @param {string} req.params.id - Product UUID
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with:
 *   - 200: Product archived successfully (returns success message)
 *   - 404: Product not found or already archived
 * @throws {Error} Passed to next() for error handling middleware
 */
async function deleteProduct(req, res, next) {
  const { id } = req.params;
  const deleted = productStore.delete(id);

  if (!deleted) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  return sendResponse(res, 200, true, { message: 'Product deleted successfully' });
}

/**
 * POST /products/:id/restore - Restore a soft-archived product
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.params - Route parameters
 * @param {string} req.params.id - Product UUID
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with:
 *   - 200: Product restored successfully (returns restored product)
 *   - 404: Product not found or not archived
 * @throws {Error} Passed to next() for error handling middleware
 */
async function restoreProduct(req, res, next) {
  const { id } = req.params;
  const restored = productStore.restore(id);

  if (!restored) {
    return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
  }

  const product = productStore.findById(id);
  return sendResponse(res, 200, true, product);
}

/**
 * Express handler for GET /products - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const getAllProductsHandler = catchAsync(getAllProducts);

/**
 * Express handler for GET /products/:id - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const getProductByIdHandler = catchAsync(getProductById);

/**
 * Express handler for POST /products - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const createProductHandler = catchAsync(createProduct);

/**
 * Express handler for PUT /products/:id - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const updateProductHandler = catchAsync(updateProduct);

/**
 * Express handler for DELETE /products/:id - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const deleteProductHandler = catchAsync(deleteProduct);

/**
 * Express handler for POST /products/:id/restore - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const restoreProductHandler = catchAsync(restoreProduct);

/**
 * PATCH /products/bulk-status - Bulk update product statuses
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.body - Request body
 * @param {string[]} req.body.ids - Array of product UUIDs (deduplicated internally)
 * @param {string} req.body.status - New status (active, inactive, discontinued)
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with:
 *   - 200: Bulk update completed (returns updated products and not-found IDs)
 *   - 400: Validation failed (invalid UUID, missing/empty ids, invalid status)
 *   - 500: Internal server error (passed to error handler via catchAsync)
 * @throws {Error} Passed to next() for error handling middleware
 */
async function bulkUpdateStatus(req, res, next) {
  const { ids, status } = req.body;
  const result = productStore.bulkUpdateStatus(ids, status);

  return sendResponse(res, 200, true, {
    updated: result.updated,
    notFound: result.notFound
  });
}

/**
 * Express handler for PATCH /products/bulk-status - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const bulkUpdateStatusHandler = catchAsync(bulkUpdateStatus);

/**
 * POST /products/bulk - Create multiple products in a single atomic operation
 * @param {import("express").Request} req - Express request object
 * @param {Object} req.body - Request body
 * @param {Object[]} req.body.products - Array of product data objects
 * @param {import("express").Response} res - Express response object
 * @param {import("express").NextFunction} next - Express next middleware function
 * @returns {Promise<void>} Responds with:
 *   - 201: Batch created successfully (returns array of created products)
 *   - 400: Invalid request body (not an array, empty, >100 items)
 *   - 422: Validation failed (details array with all errors including duplicates within batch)
 *   - 409: Duplicate SKU already exists in store
 * @throws {Error} Passed to next() for error handling middleware
 */
async function createBulk(req, res, next) {
  const { products } = req.body;
  const createdProducts = productStore.createBulk(products);
  return sendResponse(res, 201, true, createdProducts);
}

/**
 * Express handler for POST /products/bulk - wrapped with catchAsync for error handling
 * @type {import("express").RequestHandler}
 */
export const createBulkHandler = catchAsync(createBulk);

export {
  getAllProductsHandler as getAllProducts,
  getProductByIdHandler as getProductById,
  createProductHandler as createProduct,
  updateProductHandler as updateProduct,
  deleteProductHandler as deleteProduct,
  restoreProductHandler as restoreProduct,
  bulkUpdateStatusHandler as bulkUpdateStatus,
  createBulkHandler as createBulk
};