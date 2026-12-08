import { productStore } from '../models/product.js';

function createResponse(success, data = null, error = null) {
  return { success, data, error };
}

function sendResponse(res, statusCode, success, data = null, error = null) {
  return res.status(statusCode).json(createResponse(success, data, error));
}

export async function getAllProducts(req, res, next) {
  try {
    const filters = {
      category: req.query.category,
      status: req.query.status,
      minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      search: req.query.search
    };

    Object.keys(filters).forEach(key => filters[key] === undefined && delete filters[key]);

    const products = productStore.findAll(filters);
    return sendResponse(res, 200, true, products);
  } catch (err) {
    next(err);
  }
}

export async function getProductById(req, res, next) {
  try {
    const { id } = req.params;
    const product = productStore.findById(id);

    if (!product) {
      return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
    }

    return sendResponse(res, 200, true, product);
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const product = productStore.create(req.body);
    return sendResponse(res, 201, true, product);
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const { id } = req.params;
    const updatedProduct = productStore.update(id, req.body);

    if (!updatedProduct) {
      return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
    }

    return sendResponse(res, 200, true, updatedProduct);
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const { id } = req.params;
    const deleted = productStore.delete(id);

    if (!deleted) {
      return sendResponse(res, 404, false, null, { message: 'Product not found', code: 'NOT_FOUND' });
    }

    return sendResponse(res, 200, true, { message: 'Product deleted successfully' });
  } catch (err) {
    next(err);
  }
}