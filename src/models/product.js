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
    /** @type {Map<string, Set<string>>} Category to set of product IDs for O(1) category filtering */
    this.categoryIndex = new Map();
    /** @type {Map<string, Set<string>>} Status to set of product IDs for O(1) status filtering */
    this.statusIndex = new Map();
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
      if (typeof data.price !== 'number' || data.price < 0.01) {
        errors.push('price must be a positive number (minimum 0.01)');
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
   * Uses indexed Maps for O(1) category and status lookups.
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
    // Start with candidate product IDs using indexes for category and status
    let candidateIds;

    const hasCategoryFilter = Boolean(filters.category);
    const hasStatusFilter = Boolean(filters.status);

    if (hasCategoryFilter && hasStatusFilter) {
      // Intersect category and status indexes
      const categoryIds = this.categoryIndex.get(filters.category) || new Set();
      const statusIds = this.statusIndex.get(filters.status) || new Set();
      candidateIds = new Set([...categoryIds].filter(id => statusIds.has(id)));
    } else if (hasCategoryFilter) {
      // Use category index
      candidateIds = new Set(this.categoryIndex.get(filters.category) || []);
    } else if (hasStatusFilter) {
      // Use status index
      candidateIds = new Set(this.statusIndex.get(filters.status) || []);
    } else {
      // No indexable filters - start with all non-archived products
      candidateIds = new Set(
        Array.from(this.products.entries())
          .filter(([, p]) => p.archivedAt === null)
          .map(([id]) => id)
      );
    }

    // Convert to product objects and apply remaining filters
    let results = Array.from(candidateIds)
      .map(id => this.products.get(id))
      .filter(p => p !== undefined && p.archivedAt === null);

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
   * Adds a product ID to the category index.
   * @private
   * @param {string} category - Product category
   * @param {string} productId - Product UUID
   */
  _addToCategoryIndex(category, productId) {
    if (!this.categoryIndex.has(category)) {
      this.categoryIndex.set(category, new Set());
    }
    this.categoryIndex.get(category).add(productId);
  }

  /**
   * Removes a product ID from the category index.
   * @private
   * @param {string} category - Product category
   * @param {string} productId - Product UUID
   */
  _removeFromCategoryIndex(category, productId) {
    const ids = this.categoryIndex.get(category);
    if (ids) {
      ids.delete(productId);
      if (ids.size === 0) {
        this.categoryIndex.delete(category);
      }
    }
  }

  /**
   * Adds a product ID to the status index.
   * @private
   * @param {string} status - Product status
   * @param {string} productId - Product UUID
   */
  _addToStatusIndex(status, productId) {
    if (!this.statusIndex.has(status)) {
      this.statusIndex.set(status, new Set());
    }
    this.statusIndex.get(status).add(productId);
  }

  /**
   * Removes a product ID from the status index.
   * @private
   * @param {string} status - Product status
   * @param {string} productId - Product UUID
   */
  _removeFromStatusIndex(status, productId) {
    const ids = this.statusIndex.get(status);
    if (ids) {
      ids.delete(productId);
      if (ids.size === 0) {
        this.statusIndex.delete(status);
      }
    }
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
    // Add to category and status indexes (non-archived products only)
    this._addToCategoryIndex(product.category, product.id);
    this._addToStatusIndex(product.status, product.id);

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

    // Update category index if category changed
    if (patch.category !== undefined && patch.category !== product.category) {
      this._removeFromCategoryIndex(product.category, id);
      this._addToCategoryIndex(patch.category, id);
    }

    // Update status index if status changed
    if (patch.status !== undefined && patch.status !== product.status) {
      this._removeFromStatusIndex(product.status, id);
      this._addToStatusIndex(patch.status, id);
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

    // Remove from category and status indexes (archived products excluded from findAll)
    this._removeFromCategoryIndex(product.category, id);
    this._removeFromStatusIndex(product.status, id);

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
    // Add back to category and status indexes
    this._addToCategoryIndex(product.category, id);
    this._addToStatusIndex(product.status, id);
    return true;
  }

  /**
   * Updates the status of multiple products in bulk.
   * @param {string[]} ids - Array of product UUIDs (deduplicated internally)
   * @param {string} status - New status (active, inactive, discontinued)
   * @returns {Object} Result with updated products and any not-found IDs
   * @returns {Product[]} result.updated - Successfully updated products
   * @returns {string[]} result.notFound - IDs that were not found or archived
   * @throws {Error} ValidationError (statusCode 400) if status is invalid
   */
  bulkUpdateStatus(ids, status) {
    // Deduplicate input IDs to avoid processing same product twice
    const uniqueIds = [...new Set(ids)];

    const updated = [];
    const notFound = [];

    for (const id of uniqueIds) {
      const product = this.products.get(id);
      if (!product || product.archivedAt !== null) {
        notFound.push(id);
        continue;
      }

      // Update status index
      this._removeFromStatusIndex(product.status, id);
      this._addToStatusIndex(status, id);

      const updatedProduct = {
        ...product,
        status
      };

      this.products.set(id, updatedProduct);
      updated.push(updatedProduct);
    }

    return { updated, notFound };
  }

  /**
   * Creates multiple products in a single atomic operation.
   * Validates all products first; if ANY validation fails, NO products are created.
   * @param {Object[]} productsArray - Array of product data objects
   * @param {string} productsArray[].name - Product name (required, non-empty)
   * @param {string} productsArray[].sku - Unique SKU (required, non-empty)
   * @param {string} [productsArray[].description=''] - Optional description
   * @param {string} [productsArray[].category='other'] - Category (defaults to 'other')
   * @param {number} productsArray[].price - Price in dollars (required, positive, max 2 decimals)
   * @param {number} [productsArray[].stock=0] - Initial stock (defaults to 0)
   * @param {string} [productsArray[].status='active'] - Status (defaults to 'active')
   * @returns {Product[]} Array of created products with generated IDs and timestamps
   * @throws {Error} ValidationError (statusCode 400) if data fails validation or array is invalid
   * @throws {Error} ValidationError (statusCode 422) if semantic validation fails (duplicate SKU in batch)
   * @throws {Error} ConflictError (statusCode 409) if any SKU already exists in store
   */
  createBulk(productsArray) {
    // Validate input is an array
    if (!Array.isArray(productsArray)) {
      const error = new Error('Validation failed');
      error.errors = ['products must be an array'];
      error.statusCode = 400;
      throw error;
    }

    // Validate array length
    if (productsArray.length === 0) {
      const error = new Error('Validation failed');
      error.errors = ['products must be a non-empty array'];
      error.statusCode = 400;
      throw error;
    }

    if (productsArray.length > 100) {
      const error = new Error('Validation failed');
      error.errors = ['products array must not exceed 100 items'];
      error.statusCode = 400;
      throw error;
    }

    // Validate each product and collect errors
    const allErrors = [];
    const skusInBatch = new Set();

    for (let i = 0; i < productsArray.length; i++) {
      const product = productsArray[i];

      // Validate individual product
      const errors = this.validateProduct(product);
      if (errors.length > 0) {
        errors.forEach(err => allErrors.push(`products[${i}]: ${err}`));
      }

      // Check for duplicate SKU within batch
      const sku = product.sku?.trim();
      if (sku) {
        if (skusInBatch.has(sku)) {
          allErrors.push(`products[${i}]: duplicate SKU within batch`);
        } else {
          skusInBatch.add(sku);
        }
      }
    }

    // If any validation errors, reject entire batch
    if (allErrors.length > 0) {
      const error = new Error('Validation failed');
      error.errors = allErrors;
      // Use 422 for semantic validation failures (duplicates within batch)
      const hasDuplicateInBatch = allErrors.some(e => e.includes('duplicate SKU within batch'));
      error.statusCode = hasDuplicateInBatch ? 422 : 400;
      throw error;
    }

    // Check SKU uniqueness against store (including archived) AND create products atomically
    // Single loop: check then immediately insert. On conflict, roll back all products created in this batch.
    const createdProducts = [];
    const createdSkus = [];

    for (const data of productsArray) {
      const sku = data.sku.trim();

      // Check SKU uniqueness against store (including archived)
      if (this.skuIndex.has(sku)) {
        // Rollback: remove all products created in this batch
        for (const createdProduct of createdProducts) {
          this.products.delete(createdProduct.id);
          this.skuIndex.delete(createdProduct.sku);
          this._removeFromCategoryIndex(createdProduct.category, createdProduct.id);
          this._removeFromStatusIndex(createdProduct.status, createdProduct.id);
        }
        const error = new Error('SKU already exists');
        error.errors = ['sku must be unique'];
        error.statusCode = 409;
        throw error;
      }

      const product = {
        id: uuidv4(),
        name: data.name.trim(),
        sku: sku,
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
      this._addToCategoryIndex(product.category, product.id);
      this._addToStatusIndex(product.status, product.id);

      createdProducts.push(product);
      createdSkus.push(sku);
    }

    return createdProducts;
  }
}
// End of product model


/**
 * Singleton instance of ProductStore for application-wide product management.
 * @type {ProductStore}
 */
export const productStore = new ProductStore();