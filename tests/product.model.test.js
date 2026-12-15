import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { productStore } from '../src/models/product.js';

function resetStore() {
  productStore.products.clear();
  productStore.skuIndex.clear();
  productStore.categoryIndex.clear();
  productStore.statusIndex.clear();
}

describe('productStore.create()', () => {
  beforeEach(resetStore);

  it('returns a product with all required fields including a uuid id', () => {
    const p = productStore.create({
      name: 'Test Product',
      sku: 'TP-001',
      category: 'electronics',
      price: 9.99,
      stock: 10
    });
    assert.ok(p.id, 'id should exist');
    assert.match(p.id, /^[0-9a-f-]{36}$/, 'id should be UUID v4');
    assert.equal(p.name, 'Test Product');
    assert.equal(p.sku, 'TP-001');
    assert.equal(p.category, 'electronics');
    assert.equal(p.price, 9.99);
    assert.equal(p.stock, 10);
    assert.equal(p.description, '');
    assert.ok(p.createdAt instanceof Date, 'createdAt should be Date');
  });

  it('sets status to "active" and archivedAt to null by default', () => {
    const p = productStore.create({ name: 'P', sku: 'S', price: 1 });
    assert.equal(p.status, 'active');
    assert.equal(p.archivedAt, null);
  });

  it('throws if name is missing', () => {
    assert.throws(
      () => productStore.create({ sku: 'S', price: 1 }),
      /Validation failed/
    );
  });

  it('throws if sku is missing', () => {
    assert.throws(
      () => productStore.create({ name: 'P', price: 1 }),
      /Validation failed/
    );
  });

  it('throws if price is zero or negative', () => {
    assert.throws(
      () => productStore.create({ name: 'P', sku: 'S', price: 0 }),
      /Validation failed/
    );
    assert.throws(
      () => productStore.create({ name: 'P', sku: 'S', price: -5 }),
      /Validation failed/
    );
  });

  it('accepts stock = 0 (out of stock is valid)', () => {
    const p = productStore.create({ name: 'Out of Stock', sku: 'OOS-001', price: 10, stock: 0 });
    assert.equal(p.stock, 0);
    assert.equal(p.status, 'active');
  });

  it('throws if a product with the same sku already exists', () => {
    productStore.create({ name: 'P1', sku: 'DUP', price: 1 });
    assert.throws(
      () => productStore.create({ name: 'P2', sku: 'DUP', price: 2 }),
      /SKU already exists/
    );
  });

  it('Two concurrent creates with same SKU - only one succeeds', () => {
    const payload = { name: 'Concurrent', sku: 'CONCURRENT-001', price: 10, stock: 5 };
    // In synchronous in-memory store, second create throws immediately
    // This test documents expected behavior for concurrent scenarios
    const result1 = productStore.create(payload);
    let errorThrown = false;
    try { productStore.create(payload); } catch (e) { errorThrown = true; }
    assert.equal(result1.sku, 'CONCURRENT-001');
    assert.ok(errorThrown, 'second create with same SKU should throw');
  });
});

describe('productStore.findAll()', () => {
  beforeEach(resetStore);

  it('returns empty array when the store is empty', () => {
    const all = productStore.findAll({});
    assert.deepEqual(all, []);
  });

  it('returns all non-archived products', () => {
    const p1 = productStore.create({ name: 'P1', sku: 'S1', price: 10 });
    const p2 = productStore.create({ name: 'P2', sku: 'S2', price: 20 });
    productStore.delete(p1.id);
    const all = productStore.findAll({});
    assert.equal(all.length, 1);
    assert.equal(all[0].id, p2.id);
  });

  it('returns only products matching the category', () => {
    productStore.create({ name: 'P1', sku: 'S1', category: 'electronics', price: 10 });
    productStore.create({ name: 'P2', sku: 'S2', category: 'clothing', price: 20 });
    productStore.create({ name: 'P3', sku: 'S3', category: 'electronics', price: 30 });
    const electronics = productStore.findAll({ category: 'electronics' });
    assert.equal(electronics.length, 2);
    assert.ok(electronics.every(p => p.category === 'electronics'));
  });

  it('returns only products matching the status', () => {
    productStore.create({ name: 'P1', sku: 'S1', status: 'active', price: 10 });
    productStore.create({ name: 'P2', sku: 'S2', status: 'inactive', price: 20 });
    productStore.create({ name: 'P3', sku: 'S3', status: 'active', price: 30 });
    const active = productStore.findAll({ status: 'active' });
    assert.equal(active.length, 2);
    assert.ok(active.every(p => p.status === 'active'));
  });

  it('returns products matching both category and status (intersects indexes)', () => {
    productStore.create({ name: 'P1', sku: 'S1', category: 'electronics', status: 'active', price: 10 });
    productStore.create({ name: 'P2', sku: 'S2', category: 'electronics', status: 'inactive', price: 20 });
    productStore.create({ name: 'P3', sku: 'S3', category: 'clothing', status: 'active', price: 30 });
    productStore.create({ name: 'P4', sku: 'S4', category: 'clothing', status: 'inactive', price: 40 });
    const activeElectronics = productStore.findAll({ category: 'electronics', status: 'active' });
    assert.equal(activeElectronics.length, 1);
    assert.equal(activeElectronics[0].sku, 'S1');
  });

  it('returns products with price within the range (inclusive)', () => {
    productStore.create({ name: 'P1', sku: 'S1', price: 10 });
    productStore.create({ name: 'P2', sku: 'S2', price: 50 });
    productStore.create({ name: 'P3', sku: 'S3', price: 100 });
    productStore.create({ name: 'P4', sku: 'S4', price: 200 });
    const mid = productStore.findAll({ minPrice: 20, maxPrice: 80 });
    assert.equal(mid.length, 1);
    assert.equal(mid[0].price, 50);
  });

  it('returns only products with stock > 0 for inStock=true', () => {
    productStore.create({ name: 'In Stock', sku: 'S1', price: 10, stock: 5 });
    productStore.create({ name: 'Out of Stock', sku: 'S2', price: 20, stock: 0 });
    const inStock = productStore.findAll({ inStock: 'true' });
    assert.equal(inStock.length, 1);
    assert.equal(inStock[0].name, 'In Stock');
  });

  it('returns products whose name or description contains the search term', () => {
    productStore.create({ name: 'Wireless Mouse', sku: 'S1', price: 10 });
    productStore.create({ name: 'Keyboard', sku: 'S2', description: 'wireless connection', price: 20 });
    productStore.create({ name: 'Monitor', sku: 'S3', price: 30 });
    const results = productStore.findAll({ search: 'wireless' });
    assert.equal(results.length, 2);
  });

  it('category filter uses index (archived products excluded from index)', () => {
    const p1 = productStore.create({ name: 'P1', sku: 'S1', category: 'electronics', price: 10 });
    const p2 = productStore.create({ name: 'P2', sku: 'S2', category: 'electronics', price: 20 });
    productStore.delete(p1.id); // archive p1
    const electronics = productStore.findAll({ category: 'electronics' });
    assert.equal(electronics.length, 1);
    assert.equal(electronics[0].id, p2.id);
    // Verify index doesn't contain archived product
    const categoryIds = productStore.categoryIndex.get('electronics');
    assert.ok(categoryIds);
    assert.equal(categoryIds.size, 1);
    assert.ok(categoryIds.has(p2.id));
    assert.ok(!categoryIds.has(p1.id));
  });

  it('status filter uses index (archived products excluded from index)', () => {
    const p1 = productStore.create({ name: 'P1', sku: 'S1', status: 'active', price: 10 });
    const p2 = productStore.create({ name: 'P2', sku: 'S2', status: 'active', price: 20 });
    productStore.delete(p1.id); // archive p1
    const active = productStore.findAll({ status: 'active' });
    assert.equal(active.length, 1);
    assert.equal(active[0].id, p2.id);
    // Verify index doesn't contain archived product
    const statusIds = productStore.statusIndex.get('active');
    assert.ok(statusIds);
    assert.equal(statusIds.size, 1);
    assert.ok(statusIds.has(p2.id));
    assert.ok(!statusIds.has(p1.id));
  });

  it('restore adds product back to indexes', () => {
    const p1 = productStore.create({ name: 'P1', sku: 'S1', category: 'electronics', status: 'active', price: 10 });
    productStore.delete(p1.id);
    productStore.restore(p1.id);
    const electronics = productStore.findAll({ category: 'electronics' });
    const active = productStore.findAll({ status: 'active' });
    assert.equal(electronics.length, 1);
    assert.equal(active.length, 1);
    assert.equal(electronics[0].id, p1.id);
    assert.equal(active[0].id, p1.id);
  });
});

describe('productStore.findById()', () => {
  beforeEach(resetStore);

  it('returns the correct product', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const found = productStore.findById(created.id);
    assert.equal(found.id, created.id);
    assert.equal(found.name, 'P');
  });

  it('returns null for unknown id', () => {
    const found = productStore.findById('00000000-0000-0000-0000-000000000000');
    assert.equal(found, null);
  });

  it('returns null for an archived product id', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const found = productStore.findById(created.id);
    assert.equal(found, null);
  });
});

describe('productStore.findBySku()', () => {
  beforeEach(resetStore);

  it('returns the correct product', () => {
    const created = productStore.create({ name: 'P', sku: 'UNIQUE-SKU', price: 1 });
    const found = productStore.findBySku('UNIQUE-SKU');
    assert.equal(found.id, created.id);
    assert.equal(found.sku, 'UNIQUE-SKU');
  });

  it('returns null for unknown sku', () => {
    const found = productStore.findBySku('NONEXISTENT');
    assert.equal(found, null);
  });

  it('returns null for an archived product sku', () => {
    const created = productStore.create({ name: 'P', sku: 'ARCH-SKU', price: 1 });
    productStore.delete(created.id);
    const found = productStore.findBySku('ARCH-SKU');
    assert.equal(found, null);
  });
});

describe('productStore.update()', () => {
  beforeEach(resetStore);

  it('updates only the provided fields', () => {
    const created = productStore.create({
      name: 'Original',
      sku: 'SKU1',
      price: 10,
      stock: 5,
      category: 'electronics',
      status: 'active'
    });
    const updated = productStore.update(created.id, { name: 'Updated', price: 20 });
    assert.equal(updated.name, 'Updated');
    assert.equal(updated.price, 20);
    assert.equal(updated.sku, 'SKU1');
    assert.equal(updated.stock, 5);
    assert.equal(updated.category, 'electronics');
    assert.equal(updated.status, 'active');
  });

  it('does not allow overwriting id or createdAt', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const newId = '00000000-0000-0000-0000-000000000000';
    const newDate = new Date('2000-01-01');
    const updated = productStore.update(created.id, { id: newId, createdAt: newDate });
    assert.equal(updated.id, created.id);
    assert.equal(updated.createdAt.getTime(), created.createdAt.getTime());
  });

  it('does not allow overwriting archivedAt (archived product returns null)', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const updated = productStore.update(created.id, { archivedAt: null });
    assert.equal(updated, null);
  });

  it('returns null for unknown id', () => {
    const updated = productStore.update('00000000-0000-0000-0000-000000000000', { name: 'X' });
    assert.equal(updated, null);
  });

  it('returns null for archived product', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const updated = productStore.update(created.id, { name: 'X' });
    assert.equal(updated, null);
  });

  it('updates category index when category changes', () => {
    const created = productStore.create({ name: 'P', sku: 'S', category: 'electronics', price: 10 });
    assert.equal(productStore.categoryIndex.get('electronics').size, 1);
    assert.equal(productStore.categoryIndex.has('clothing'), false);

    productStore.update(created.id, { category: 'clothing' });

    assert.equal(productStore.categoryIndex.get('electronics'), undefined);
    assert.equal(productStore.categoryIndex.get('clothing').size, 1);
    assert.ok(productStore.categoryIndex.get('clothing').has(created.id));

    const electronics = productStore.findAll({ category: 'electronics' });
    const clothing = productStore.findAll({ category: 'clothing' });
    assert.equal(electronics.length, 0);
    assert.equal(clothing.length, 1);
    assert.equal(clothing[0].id, created.id);
  });

  it('updates status index when status changes', () => {
    const created = productStore.create({ name: 'P', sku: 'S', status: 'active', price: 10 });
    assert.equal(productStore.statusIndex.get('active').size, 1);
    assert.equal(productStore.statusIndex.has('inactive'), false);

    productStore.update(created.id, { status: 'inactive' });

    assert.equal(productStore.statusIndex.get('active'), undefined);
    assert.equal(productStore.statusIndex.get('inactive').size, 1);
    assert.ok(productStore.statusIndex.get('inactive').has(created.id));

    const active = productStore.findAll({ status: 'active' });
    const inactive = productStore.findAll({ status: 'inactive' });
    assert.equal(active.length, 0);
    assert.equal(inactive.length, 1);
    assert.equal(inactive[0].id, created.id);
  });

  it('updates both category and status indexes when both change', () => {
    const created = productStore.create({ name: 'P', sku: 'S', category: 'electronics', status: 'active', price: 10 });
    productStore.update(created.id, { category: 'clothing', status: 'discontinued' });

    assert.equal(productStore.categoryIndex.get('electronics'), undefined);
    assert.equal(productStore.categoryIndex.get('clothing').size, 1);
    assert.equal(productStore.statusIndex.get('active'), undefined);
    assert.equal(productStore.statusIndex.get('discontinued').size, 1);

    const results = productStore.findAll({ category: 'clothing', status: 'discontinued' });
    assert.equal(results.length, 1);
    assert.equal(results[0].id, created.id);
  });

  it('does not modify indexes when category/status unchanged', () => {
    const created = productStore.create({ name: 'P', sku: 'S', category: 'electronics', status: 'active', price: 10 });
    const initialCategoryIndexSize = productStore.categoryIndex.get('electronics').size;
    const initialStatusIndexSize = productStore.statusIndex.get('active').size;

    productStore.update(created.id, { name: 'New Name', price: 20 });

    assert.equal(productStore.categoryIndex.get('electronics').size, initialCategoryIndexSize);
    assert.equal(productStore.statusIndex.get('active').size, initialStatusIndexSize);
  });
});

describe('productStore.delete()', () => {
  beforeEach(resetStore);

  it('sets archivedAt (soft archive, record is kept)', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const result = productStore.delete(created.id);
    assert.equal(result, true);
    const product = productStore.products.get(created.id);
    assert.ok(product.archivedAt instanceof Date);
  });

  it('archived product excluded from findAll()', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const all = productStore.findAll({});
    assert.equal(all.length, 0);
  });

  it('returns false for unknown id', () => {
    const result = productStore.delete('00000000-0000-0000-0000-000000000000');
    assert.equal(result, false);
  });

  it('returns false for already archived product', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const result = productStore.delete(created.id);
    assert.equal(result, false);
  });
});

describe('productStore.restore()', () => {
  beforeEach(resetStore);

  it('clears archivedAt', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const result = productStore.restore(created.id);
    assert.equal(result, true);
    const product = productStore.products.get(created.id);
    assert.equal(product.archivedAt, null);
  });

  it('restored product reappears in findAll()', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    productStore.restore(created.id);
    const all = productStore.findAll({});
    assert.equal(all.length, 1);
    assert.equal(all[0].id, created.id);
  });

  it('returns false for unknown id', () => {
    const result = productStore.restore('00000000-0000-0000-0000-000000000000');
    assert.equal(result, false);
  });

  it('returns false for non-archived product', () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const result = productStore.restore(created.id);
    assert.equal(result, false);
  });
});