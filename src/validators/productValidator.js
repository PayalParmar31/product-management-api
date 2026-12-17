import { body, query, param, validationResult } from 'express-validator';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(err => err.msg);
    return res.status(400).json({
      success: false,
      data: null,
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: formattedErrors
      }
    });
  }
  next();
}

export const validateCreate = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('name is required and must be a non-empty string')
    .isString()
    .withMessage('name must be a string')
    .trim(),

  body('sku')
    .exists({ checkFalsy: true })
    .withMessage('sku is required and must be a non-empty string')
    .isString()
    .withMessage('sku must be a string')
    .trim(),

  body('description')
    .optional()
    .isString()
    .withMessage('description must be a string'),

  body('category')
    .optional()
    .isIn(VALID_CATEGORIES)
    .withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),

  body('price')
    .exists({ checkFalsy: true })
    .withMessage('price is required')
    .isFloat({ min: 0.01 })
    .withMessage('price must be a positive number')
    .custom(value => {
      if (!Number.isInteger(value * 100)) {
        throw new Error('price must have up to 2 decimal places');
      }
      return true;
    }),

  body('stock')
    .optional()
    .isInt({ min: 0 })
    .withMessage('stock must be a non-negative integer'),

  body('status')
    .optional()
    .isIn(VALID_STATUSES)
    .withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),

  handleValidationErrors
];

export const validateUpdate = [
  param('id')
    .isUUID()
    .withMessage('id must be a valid UUID'),

  body('name')
    .optional()
    .isString()
    .withMessage('name must be a string')
    .trim()
    .notEmpty()
    .withMessage('name must be a non-empty string'),

  body('sku')
    .optional()
    .isString()
    .withMessage('sku must be a string')
    .trim()
    .notEmpty()
    .withMessage('sku must be a non-empty string'),

  body('description')
    .optional()
    .isString()
    .withMessage('description must be a string'),

  body('category')
    .optional()
    .isIn(VALID_CATEGORIES)
    .withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),

  body('price')
    .optional()
    .isFloat({ min: 0.01 })
    .withMessage('price must be a positive number')
    .custom(value => {
      if (!Number.isInteger(value * 100)) {
        throw new Error('price must have up to 2 decimal places');
      }
      return true;
    }),

  body('stock')
    .optional()
    .isInt({ min: 0 })
    .withMessage('stock must be a non-negative integer'),

  body('status')
    .optional()
    .isIn(VALID_STATUSES)
    .withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),

  handleValidationErrors
];

export const validateFilters = [
  query('category')
    .optional()
    .isIn(VALID_CATEGORIES)
    .withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),

  query('status')
    .optional()
    .isIn(VALID_STATUSES)
    .withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),

  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('minPrice must be a non-negative number'),

  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('maxPrice must be a non-negative number'),

  query('inStock')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('inStock must be "true" or "false"'),

  query('search')
    .optional()
    .isString()
    .withMessage('search must be a string'),

  handleValidationErrors
];

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const validateIdParam = [
  param('id')
    .matches(UUID_V4_REGEX)
    .withMessage('id must be a valid UUID v4'),
  handleValidationErrors
];

export const validateBulkStatusUpdate = [
  body('ids')
    .exists({ checkFalsy: true })
    .withMessage('ids is required and must be a non-empty array')
    .isArray({ min: 1 })
    .withMessage('ids must be a non-empty array')
    .custom(value => {
      if (!Array.isArray(value)) return true;
      for (const id of value) {
        const trimmedId = id.trim();
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(trimmedId)) {
          throw new Error('each id must be a valid UUID');
        }
      }
      return true;
    }),

  body('status')
    .exists({ checkFalsy: true })
    .withMessage('status is required')
    .isIn(VALID_STATUSES)
    .withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),

  handleValidationErrors
];

export const validateBulkImport = [
  body('products')
    .exists({ checkFalsy: true })
    .withMessage('products is required and must be a non-empty array')
    .isArray({ min: 1, max: 100 })
    .withMessage('products must be a non-empty array with at most 100 items')
    .custom(value => {
      if (!Array.isArray(value)) return true;

      for (let i = 0; i < value.length; i++) {
        const product = value[i];

        if (!product || typeof product !== 'object') {
          throw new Error(`products[${i}]: must be an object`);
        }

        // Validate name
        if (!product.name || typeof product.name !== 'string' || product.name.trim() === '') {
          throw new Error(`products[${i}]: name is required and must be a non-empty string`);
        }
        if (product.name.length > 255) {
          throw new Error(`products[${i}]: name must be at most 255 characters`);
        }

        // Validate sku
        if (!product.sku || typeof product.sku !== 'string' || product.sku.trim() === '') {
          throw new Error(`products[${i}]: sku is required and must be a non-empty string`);
        }
        if (product.sku.length > 100) {
          throw new Error(`products[${i}]: sku must be at most 100 characters`);
        }

        // Validate description
        if (product.description !== undefined && typeof product.description !== 'string') {
          throw new Error(`products[${i}]: description must be a string`);
        }

        // Validate category
        if (product.category !== undefined && !VALID_CATEGORIES.includes(product.category)) {
          throw new Error(`products[${i}]: category must be one of: ${VALID_CATEGORIES.join(', ')}`);
        }

        // Validate price
        if (product.price === undefined) {
          throw new Error(`products[${i}]: price is required`);
        }
        if (typeof product.price !== 'number' || product.price <= 0) {
          throw new Error(`products[${i}]: price must be a positive number`);
        }
        if (!Number.isInteger(product.price * 100)) {
          throw new Error(`products[${i}]: price must have up to 2 decimal places`);
        }

        // Validate stock
        if (product.stock !== undefined) {
          if (!Number.isInteger(product.stock) || product.stock < 0) {
            throw new Error(`products[${i}]: stock must be a non-negative integer`);
          }
        }

        // Validate status
        if (product.status !== undefined && !VALID_STATUSES.includes(product.status)) {
          throw new Error(`products[${i}]: status must be one of: ${VALID_STATUSES.join(', ')}`);
        }
      }

      return true;
    }),

  handleValidationErrors
];