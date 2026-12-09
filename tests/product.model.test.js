import { productStore } from '../src/models/product.js';
import { v4 as uuidv4 } from 'uuid';

function uniqueSku(prefix) {
  return `${prefix}-${uuidv4().slice(0, 8)}`;
}

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}: expected ${expected}, got ${actual}`);
}

function assertOk(value, message) {
  if (!value) throw new Error(`Assertion failed: ${message}`);
}

console.log('Running productModel tests...\n');

try {
  // Test 1: archives the product (sets archivedAt, excludes from findAll)
  console.log('Test 1: delete() archives the product...');
  const p1 = productStore.create({
    name: 'Test Product', sku: uniqueSku('TP'),
    category: 'other', price: 9.99, stock: 10
  });

  const deleted = productStore.delete(p1.id);
  assertEqual(deleted, true, 'delete should return true');

  // Archived product should have archivedAt set
  const archived = productStore.products.get(p1.id);
  assertOk(archived.archivedAt !== null, 'archivedAt should be set');
  assertOk(archived.archivedAt instanceof Date, 'archivedAt should be a Date');

  // findAll should exclude archived products
  const all = productStore.findAll({});
  assertEqual(all.length, 0, 'findAll should return empty array for archived product');

  console.log('✓ Test 1 passed\n');

  // Test 2: restore() clears archivedAt and returns product to findAll
  console.log('Test 2: restore() clears archivedAt...');
  const p2 = productStore.create({
    name: 'Restore Test', sku: uniqueSku('RT'),
    category: 'other', price: 20.00, stock: 5
  });

  productStore.delete(p2.id);
  const restored = productStore.restore(p2.id);
  assertEqual(restored, true, 'restore should return true');

  // archivedAt should be null again
  const product = productStore.products.get(p2.id);
  assertEqual(product.archivedAt, null, 'archivedAt should be null after restore');

  // findAll should include restored product
  const all2 = productStore.findAll({});
  assertEqual(all2.length, 1, 'findAll should include restored product');
  assertEqual(all2[0].id, p2.id, 'restored product should have correct id');

  console.log('✓ Test 2 passed\n');

  console.log('All tests passed!');
} catch (err) {
  console.error('✗ Test failed:', err.message);
  process.exit(1);
}