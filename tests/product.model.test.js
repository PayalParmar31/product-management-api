import { productStore } from '../src/models/product.js';

let passCount = 0;
let failCount = 0;

function resetStore() {
  productStore.products.clear();
  productStore.skuIndex.clear();
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}: expected ${expected}, got ${actual}`);
}

function assertMatch(str, regex, message) {
  if (!regex.test(str)) throw new Error(`${message}: ${str} does not match ${regex}`);
}

function assertThrows(fn, regex, message) {
  let threw = false;
  try { fn(); } catch (e) {
    threw = true;
    if (regex && !regex.test(e.message)) throw new Error(`${message}: wrong error message: ${e.message}`);
  }
  if (!threw) throw new Error(`${message}: expected to throw`);
}

function assertDeepEqual(actual, expected, message) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: ${JSON.stringify(actual)} !== ${JSON.stringify(expected)}`);
  }
}

function assertOk(value, message) {
  if (!value) throw new Error(`${message}: value is falsy`);
}

function assertInstanceOf(obj, cls, message) {
  if (!(obj instanceof cls)) throw new Error(`${message}: not an instance of ${cls.name}`);
}

async function runTest(name, fn) {
  resetStore();
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passCount++;
  } catch (e) {
    console.log(`  ✗ ${name}: ${e.message}`);
    failCount++;
  }
}

async function run() {
  console.log('\n=== productStore.create() ===');
  await runTest('returns a product with all required fields including a uuid id', async () => {
    const p = productStore.create({ name: 'Test Product', sku: 'TP-001', category: 'electronics', price: 9.99, stock: 10 });
    assert(p.id, 'id should exist');
    assertMatch(p.id, /^[0-9a-f-]{36}$/, 'id should be UUID v4');
    assertEqual(p.name, 'Test Product');
    assertEqual(p.sku, 'TP-001');
    assertEqual(p.category, 'electronics');
    assertEqual(p.price, 9.99);
    assertEqual(p.stock, 10);
    assertEqual(p.description, '');
    assertInstanceOf(p.createdAt, Date, 'createdAt should be Date');
  });

  await runTest('sets status to "active" and archivedAt to null by default', async () => {
    const p = productStore.create({ name: 'P', sku: 'S', price: 1 });
    assertEqual(p.status, 'active');
    assertEqual(p.archivedAt, null);
  });

  await runTest('throws if name is missing', async () => {
    assertThrows(() => productStore.create({ sku: 'S', price: 1 }), /Validation failed/);
  });

  await runTest('throws if sku is missing', async () => {
    assertThrows(() => productStore.create({ name: 'P', price: 1 }), /Validation failed/);
  });

  await runTest('throws if price is zero or negative', async () => {
    assertThrows(() => productStore.create({ name: 'P', sku: 'S', price: 0 }), /Validation failed/);
    assertThrows(() => productStore.create({ name: 'P', sku: 'S', price: -5 }), /Validation failed/);
  });

  await runTest('accepts stock = 0 (out of stock is valid)', async () => {
    const p = productStore.create({ name: 'Out of Stock', sku: 'OOS-001', price: 10, stock: 0 });
    assertEqual(p.stock, 0);
    assertEqual(p.status, 'active');
  });

  await runTest('throws if a product with the same sku already exists', async () => {
    productStore.create({ name: 'P1', sku: 'DUP', price: 1 });
    assertThrows(() => productStore.create({ name: 'P2', sku: 'DUP', price: 2 }), /SKU already exists/);
  });

  await runTest('Two concurrent creates with same SKU - only one succeeds', async () => {
    const payload = { name: 'Concurrent', sku: 'CONCURRENT-001', price: 10, stock: 5 };
    // In synchronous in-memory store, second create throws immediately
    // This test documents expected behavior for concurrent scenarios
    const result1 = productStore.create(payload);
    let errorThrown = false;
    try { productStore.create(payload); } catch (e) { errorThrown = true; }
    assertEqual(result1.sku, 'CONCURRENT-001');
    assertOk(errorThrown, 'second create with same SKU should throw');
  });

  console.log('\n=== productStore.findAll() ===');
  await runTest('returns empty array when the store is empty', async () => {
    const all = productStore.findAll({});
    assertDeepEqual(all, []);
  });

  await runTest('returns all non-archived products', async () => {
    const p1 = productStore.create({ name: 'P1', sku: 'S1', price: 10 });
    const p2 = productStore.create({ name: 'P2', sku: 'S2', price: 20 });
    productStore.delete(p1.id);
    const all = productStore.findAll({});
    assertEqual(all.length, 1);
    assertEqual(all[0].id, p2.id);
  });

  await runTest('returns only products matching the category', async () => {
    productStore.create({ name: 'P1', sku: 'S1', category: 'electronics', price: 10 });
    productStore.create({ name: 'P2', sku: 'S2', category: 'clothing', price: 20 });
    productStore.create({ name: 'P3', sku: 'S3', category: 'electronics', price: 30 });
    const electronics = productStore.findAll({ category: 'electronics' });
    assertEqual(electronics.length, 2);
    assert(electronics.every(p => p.category === 'electronics'));
  });

  await runTest('returns products with price within the range (inclusive)', async () => {
    productStore.create({ name: 'P1', sku: 'S1', price: 10 });
    productStore.create({ name: 'P2', sku: 'S2', price: 50 });
    productStore.create({ name: 'P3', sku: 'S3', price: 100 });
    productStore.create({ name: 'P4', sku: 'S4', price: 200 });
    const mid = productStore.findAll({ minPrice: 20, maxPrice: 80 });
    assertEqual(mid.length, 1);
    assertEqual(mid[0].price, 50);
  });

  await runTest('returns only products with stock > 0 for inStock=true', async () => {
    productStore.create({ name: 'In Stock', sku: 'S1', price: 10, stock: 5 });
    productStore.create({ name: 'Out of Stock', sku: 'S2', price: 20, stock: 0 });
    const inStock = productStore.findAll({ inStock: 'true' });
    assertEqual(inStock.length, 1);
    assertEqual(inStock[0].name, 'In Stock');
  });

  await runTest('returns products whose name or description contains the search term', async () => {
    productStore.create({ name: 'Wireless Mouse', sku: 'S1', price: 10 });
    productStore.create({ name: 'Keyboard', sku: 'S2', description: 'wireless connection', price: 20 });
    productStore.create({ name: 'Monitor', sku: 'S3', price: 30 });
    const results = productStore.findAll({ search: 'wireless' });
    assertEqual(results.length, 2);
  });

  console.log('\n=== productStore.findById() ===');
  await runTest('returns the correct product', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const found = productStore.findById(created.id);
    assertEqual(found.id, created.id);
    assertEqual(found.name, 'P');
  });

  await runTest('returns null for unknown id', async () => {
    const found = productStore.findById('00000000-0000-0000-0000-000000000000');
    assertEqual(found, null);
  });

  await runTest('returns null for an archived product id', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const found = productStore.findById(created.id);
    assertEqual(found, null);
  });

  console.log('\n=== productStore.findBySku() ===');
  await runTest('returns the correct product', async () => {
    const created = productStore.create({ name: 'P', sku: 'UNIQUE-SKU', price: 1 });
    const found = productStore.findBySku('UNIQUE-SKU');
    assertEqual(found.id, created.id);
    assertEqual(found.sku, 'UNIQUE-SKU');
  });

  await runTest('returns null for unknown sku', async () => {
    const found = productStore.findBySku('NONEXISTENT');
    assertEqual(found, null);
  });

  await runTest('returns null for an archived product sku', async () => {
    const created = productStore.create({ name: 'P', sku: 'ARCH-SKU', price: 1 });
    productStore.delete(created.id);
    const found = productStore.findBySku('ARCH-SKU');
    assertEqual(found, null);
  });

  console.log('\n=== productStore.update() ===');
  await runTest('updates only the provided fields', async () => {
    const created = productStore.create({ name: 'Original', sku: 'SKU1', price: 10, stock: 5, category: 'electronics', status: 'active' });
    const updated = productStore.update(created.id, { name: 'Updated', price: 20 });
    assertEqual(updated.name, 'Updated');
    assertEqual(updated.price, 20);
    assertEqual(updated.sku, 'SKU1');
    assertEqual(updated.stock, 5);
    assertEqual(updated.category, 'electronics');
    assertEqual(updated.status, 'active');
  });

  await runTest('does not allow overwriting id or createdAt', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const newId = '00000000-0000-0000-0000-000000000000';
    const newDate = new Date('2000-01-01');
    const updated = productStore.update(created.id, { id: newId, createdAt: newDate });
    assertEqual(updated.id, created.id);
    assertEqual(updated.createdAt.getTime(), created.createdAt.getTime());
  });

  await runTest('does not allow overwriting archivedAt (archived product returns null)', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const updated = productStore.update(created.id, { archivedAt: null });
    assertEqual(updated, null);
  });

  await runTest('returns null for unknown id', async () => {
    const updated = productStore.update('00000000-0000-0000-0000-000000000000', { name: 'X' });
    assertEqual(updated, null);
  });

  await runTest('returns null for archived product', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const updated = productStore.update(created.id, { name: 'X' });
    assertEqual(updated, null);
  });

  console.log('\n=== productStore.delete() ===');
  await runTest('sets archivedAt (soft archive, record is kept)', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const result = productStore.delete(created.id);
    assertEqual(result, true);
    const product = productStore.products.get(created.id);
    assertInstanceOf(product.archivedAt, Date);
  });

  await runTest('archived product excluded from findAll()', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const all = productStore.findAll({});
    assertEqual(all.length, 0);
  });

  await runTest('returns false for unknown id', async () => {
    const result = productStore.delete('00000000-0000-0000-0000-000000000000');
    assertEqual(result, false);
  });

  await runTest('returns false for already archived product', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const result = productStore.delete(created.id);
    assertEqual(result, false);
  });

  console.log('\n=== productStore.restore() ===');
  await runTest('clears archivedAt', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    const result = productStore.restore(created.id);
    assertEqual(result, true);
    const product = productStore.products.get(created.id);
    assertEqual(product.archivedAt, null);
  });

  await runTest('restored product reappears in findAll()', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    productStore.delete(created.id);
    productStore.restore(created.id);
    const all = productStore.findAll({});
    assertEqual(all.length, 1);
    assertEqual(all[0].id, created.id);
  });

  await runTest('returns false for unknown id', async () => {
    const result = productStore.restore('00000000-0000-0000-0000-000000000000');
    assertEqual(result, false);
  });

  await runTest('returns false for non-archived product', async () => {
    const created = productStore.create({ name: 'P', sku: 'S', price: 1 });
    const result = productStore.restore(created.id);
    assertEqual(result, false);
  });

  console.log(`\n=== Results: ${passCount} passed, ${failCount} failed ===`);
  if (failCount > 0) process.exit(1);
}

run();