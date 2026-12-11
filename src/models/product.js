import { v4 as uuidv4 } from 'uuid';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

/**
 * In-memory product store with SKU uniqueness enforcement and soft-archive support.
 * Uses a Map for O(1) lookups by ID and a secondary SKU index for O(1) SKU checks.
 */
class ProductStore {
  constructor() {
    /** @type {Map<string, Product>} */
    this.products = new Map();
    /** @type {Map<string, string>} SKU to product ID mapping for uniqueness enforcement */
    this.skuIndex = new Map();
  }

  /**
   * Validates product data against business rules.
   * @param {Object} data - Product data to validate
   * @param {string} [data.name] - Product name (required on create, 1-255 chars)
   * @param {string} [data.sku] - Stock Keeping Unit (required on create, must be unique)
   * @param {string} [data.description] - Optional product description
   * @param {string} [data.category] - Product category (electronics, clothing, food, books, other)
   * @param {number} [data.price] - Price in dollars (positive, max 2 decimal places)
   * @param {number} [data.stock] - Stock quantity (non-negative integer)
   * @param {string} [data.status] - Product status (active, inactive, discontinued)
   * @param {boolean} [isUpdate=false] - Whether this is an update (relaxes required fields)
   * @returns {string[]} Array of validation error messages (empty if valid)
   */
  validateProduct(data, isUpdate = false) {
    const errors = [];

    if (!isUpdate) {
      if (!data.name || typeof data.name !== 'string' || data.name.trim() === '') {
        errors.push('name is required and must be a non-empty string');
      }
      if (!data.sku || typeof data.sku !== 'string' || data.sku.trim() === '') {
        errors.push('sku is required and must be a non-empty string');
      }
    } else {
      if (data.name !== undefined && (typeof data.name !== 'string' || data.name.trim() === '')) {
        errors.push('name must be a non-empty string');
      }
      if (data.sku !== undefined && (typeof data.sku !== 'string' || data.sku.trim() === '')) {
        errors.push('sku must be a non-empty string');
      }
    }

    if (data.category !== undefined && !VALID_CATEGORIES.includes(data.category)) {
      errors.push(`category must be one of: ${VALID_CATEGORIES.join(', ')}`);
    }

    if (data.price !== undefined) {
      if (typeof data.price !== 'number' || data.price <= 0) {
        errors.push('price must be a positive number');
      } else if (!Number.isInteger(data.price * 100)) {
        errors.push('price must have up to 2 decimal places');
      }
    }

    if (data.stock !== undefined) {
      if (!Number.isInteger(data.stock) || data.stock < 0) {
        errors.push('stock must be a non-negative integer');
      }
    }

    if (data.status !== undefined && !VALID_STATUSES.includes(data.status)) {
      errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
    }

    return errors;
  }

  /**
   * Retrieves all non-archived products with optional filtering.
   * @param {Object} [filters={}] - Filter criteria
   * @param {string} [filters.category] - Filter by category
   * @param {string} [filters.status] - Filter by status
   * @param {number} [filters.minPrice] - Minimum price (inclusive)
   * @param {number} [filters.maxPrice] - Maximum price (inclusive)
   * @param {boolean|string} [filters.inStock] - Filter by stock availability
   * @param {string} [filters.search] - Case-insensitive search across name, SKU, and description
   * @returns {Product[]} Array of matching products (excludes soft-archived)
   */
  findAll(filters = {}) {
    let results = Array.from(this.products.values()).filter(p => p.archivedAt === null);

    if (filters.category) {
      results = results.filter(p => p.category === filters.category);
    }
    if (filters.status) {
      results = results.filter(p => p.status === filters.status);
    }
    if (filters.minPrice !== undefined) {
      results = results.filter(p => p.price >= filters.minPrice);
    }
    if (filters.maxPrice !== undefined) {
      results = results.filter(p => p.price <= filters.maxPrice);
    }
    if (filters.inStock !== undefined) {
      const inStock = filters.inStock === true || filters.inStock === 'true';
      results = results.filter(p => inStock ? p.stock > 0 : p.stock === 0);
    }
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      results = results.filter(p =>
        p.name.toLowerCase().includes(searchLower) ||
        p.sku.toLowerCase().includes(searchLower) ||
        (p.description && p.description.toLowerCase().includes(searchLower))
      );
    }

    return results;
  }

  /**
   * Finds a product by ID, excluding soft-archived products.
   * @param {string} id - Product UUID
   * @returns {Product|null} Product if found and not archived, otherwise null
   */
  findById(id) {
    const product = this.products.get(id);
    if (!product || product.archivedAt !== null) {
      return null;
    }
    return product;
  }

  /**
   * Finds a product by SKU, excluding soft-archived products.
   * @param {string} sku - Stock Keeping Unit
   * @returns {Product|null} Product if found and not archived, otherwise null
   */
  findBySku(sku) {
    const id = this.skuIndex.get(sku);
    const product = id ? this.products.get(id) : null;
    if (!product || product.archivedAt !== null) {
      return null;
    }
    return product;
  }

  /**
   * Creates a new product with validation and SKU uniqueness enforcement.
   * @param {Object} data - Product data
   * @param {string} data.name - Product name (required, non-empty)
   * @param {string} data.sku - Unique SKU (required, non-empty)
   * @param {string} [data.description=''] - Optional description
   * @param {string} [data.category='other'] - Category (defaults to 'other')
   * @param {number} data.price - Price in dollars (required, positive, max 2 decimals)
   * @param {number} [data.stock=0] - Initial stock (defaults to 0)
   * @param {string} [data.status='active'] - Status (defaults to 'active')
   * @returns {Product} The created product with generated ID and timestamps
   * @throws {Error} ValidationError (statusCode 400) if data fails validation
   * @throws {Error} ConflictError (statusCode 409) if SKU already exists
   */
  create(data) {
    const errors = this.validateProduct(data);
    if (errors.length > 0) {
      const error = new Error('Validation failed');
      error.errors = errors;
      error.statusCode = 400;
      throw error;
    }

    // Business rule: SKU must be unique across all products (including archived)
    if (this.skuIndex.has(data.sku)) {
      const error = new Error('SKU already exists');
      error.errors = ['sku must be unique'];
      error.statusCode = 409;
      throw error;
    }

    const product = {
      id: uuidv4(),
      name: data.name.trim(),
      sku: data.sku.trim(),
      description: data.description ? data.description.trim() : '',
      category: data.category || 'other',
      price: Number(data.price),
      stock: Number(data.stock) || 0,
      status: data.status || 'active',
      createdAt: new Date(),
      archivedAt: null
    };

    this.products.set(product.id, product);
    this.skuIndex.set(product.sku, product.id);

    return product;
  }

  /**
   * Updates an existing product with partial data, preserving ID and createdAt.
   * @param {string} id - Product UUID
   * @param {Object} patch - Partial product data to update
   * @param {string} [patch.name] - Product name
   * @param {string} [patch.sku] - SKU (must remain unique if changed)
   * @param {string} [patch.description] - Description
   * @param {string} [patch.category] - Category
   * @param {number} [patch.price] - Price
   * @param {number} [patch.stock] - Stock quantity
   * @param {string} [patch.status] - Status
   * @returns {Product|null} Updated product if found and not archived, otherwise null
   * @throws {Error} ValidationError (statusCode 400) if patch data fails validation
   * @throws {Error} ConflictError (statusCode 409) if new SKU conflicts with existing
   */
  update(id, patch) {
    const product = this.products.get(id);
    if (!product || product.archivedAt !== null) {
      return null;
    }

    const errors = this.validateProduct(patch, true);
    if (errors.length > 0) {
      const error = new Error('Validation failed');
      error.errors = errors;
      error.statusCode = 400;
      throw error;
    }

    // Business rule: SKU must remain unique; update secondary index if changed
    if (patch.sku !== undefined && patch.sku !== product.sku) {
      if (this.skuIndex.has(patch.sku)) {
        const error = new Error('SKU already exists');
        error.errors = ['sku must be unique'];
        error.statusCode = 409;
        throw error;
      }
      this.skuIndex.delete(product.sku);
      this.skuIndex.set(patch.sku, id);
    }

    const updatedProduct = {
      ...product,
      ...patch,
      id: product.id,
      createdAt: product.createdAt,
      price: patch.price !== undefined ? Number(patch.price) : product.price,
      stock: patch.stock !== undefined ? Number(patch.stock) : product.stock
    };

    this.products.set(id, updatedProduct);
    return updatedProduct;
  }

  /**
   * Soft-archives a product by setting archivedAt timestamp.
   * Archived products are excluded from findAll, findById, and findBySku.
   * SKU remains reserved in the index to prevent reuse.
   * @param {string} id - Product UUID
   * @returns {boolean} True if product was archived, false if not found or already archived
   */
  delete(id) {
    const product = this.products.get(id);
    if (!product || product.archivedAt !== null) {
      return false;
    }

    product.archivedAt = new Date();
    this.products.set(id, product);
    // Note: SKU stays in skuIndex to prevent reuse while archived
    return true;
  }

  /**
   * Restores a soft-archived product by clearing archivedAt timestamp.
   * @param {string} id - Product UUID
   * @returns {boolean} True if product was restored, false if not found or not archived
   */
  restore(id) {
    const product = this.products.get(id);
    if (!product || product.archivedAt === null) {
      return false;
    }

    product.archivedAt = null;
    this.products.set(id, product);
    return true;
  }
}
// End of product model


/**
 * Singleton instance of ProductStore for application-wide product management.
 * @type {ProductStore}
 */
export const productStore = new ProductStore();