// API tests for Phase 2. They use a SEPARATE database whose name ends in "_test"
// and drop it afterwards, so your real data is never touched.
//
// Database used: TEST_MONGODB_URI if set, otherwise MONGODB_URI from server/.env
// with the database name replaced by "stocksmart_test".
require('dotenv').config();
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

function deriveTestUri(uri) {
  const match = /^(mongodb(?:\+srv)?:\/\/[^/?]+)\/?([^?]*)(\?.*)?$/.exec(uri || '');
  if (!match) return null;
  return `${match[1]}/stocksmart_test${match[3] || ''}`;
}

const testUri = process.env.TEST_MONGODB_URI || deriveTestUri(process.env.MONGODB_URI);
const skipReason = testUri ? false : 'Set MONGODB_URI in server/.env (or TEST_MONGODB_URI) to run API tests';

describe('Product CRUD API (Phase 2)', { skip: skipReason }, () => {
  let app, mongoose, Product, Movement, server, base;
  let alice, bob; // { token, id }
  const ids = {}; // product ids created along the way

  const api = async (method, path, { token, body, headers = {} } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };

  const register = async (name, email) => {
    const r = await api('POST', '/api/auth/register', {
      body: { name, shopName: `${name}'s shop`, email, password: 'Secret123' },
    });
    assert.equal(r.status, 201);
    return { token: r.body.token, id: r.body.user._id };
  };

  before(async () => {
    process.env.MONGODB_URI = testUri; // must be set before the app loads its config
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
    mongoose = require('mongoose');
    await mongoose.connect(testUri);
    assert.ok(mongoose.connection.name.endsWith('_test'), 'refusing to run on a non-test database');
    await mongoose.connection.dropDatabase(); // clean slate

    app = require('../src/app');
    const User = require('../src/models/User');
    Product = require('../src/models/Product');
    Movement = require('../src/models/Movement');
    await Promise.all([User.init(), Product.init(), Movement.init()]); // build unique indexes

    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;

    alice = await register('Alice', 'alice@example.com');
    bob = await register('Bob', 'bob@example.com');
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose && mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  const create = (who, body) => api('POST', '/api/products', { token: who.token, body });
  const mouse = { name: 'Wireless Mouse', sku: 'ELE-0042-3', category: 'Electronics', sellingPrice: 15000 };

  it('needs a login: no token and bad token are 401', async () => {
    assert.equal((await api('GET', '/api/products')).status, 401);
    assert.equal((await api('GET', '/api/products', { token: 'abc.def.ghi' })).status, 401);
    assert.equal((await api('POST', '/api/products', { body: mouse })).status, 401);
  });

  it('1. creates a valid product (owner from token, quantity/stockValue start at 0)', async () => {
    const r = await create(alice, mouse);
    assert.equal(r.status, 201);
    assert.equal(r.body.success, true);
    const p = r.body.product;
    assert.equal(p.sku, 'ELE-0042-3');
    assert.equal(p.sellingPrice, 15000);
    assert.equal(p.quantity, 0);
    assert.equal(p.stockValue, 0);
    assert.equal(p.lowStockThreshold, 5);
    assert.equal(p.owner, alice.id);
    ids.mouse = p._id;
  });

  it('1b. price 0 is allowed, lowercase SKU is stored upper-case', async () => {
    const r = await create(alice, { name: 'Freebie', sku: ' oth-0100-0 ', category: 'Other', sellingPrice: 0 });
    assert.equal(r.status, 201);
    assert.equal(r.body.product.sku, 'OTH-0100-0');
    ids.freebie = r.body.product._id;
  });

  it('2. rejects an invalid SKU check digit', async () => {
    const r = await create(alice, { ...mouse, sku: 'ELE-0042-4' });
    assert.equal(r.status, 400);
    assert.equal(r.body.success, false);
    assert.match(r.body.errors.sku, /check digit/i);
  });

  it('3. rejects an SKU whose prefix does not match the category', async () => {
    const r = await create(alice, { ...mouse, sku: 'STA-0042-3' });
    assert.equal(r.status, 400);
    assert.match(r.body.errors.sku, /does not match category/);
    const r2 = await create(alice, { name: 'X', sku: 'STA-0042-3', category: 'Stationery', sellingPrice: 100 });
    assert.equal(r2.status, 400); // right prefix, wrong check digit
    const r3 = await create(alice, { ...mouse, sku: 'ELE0042' });
    assert.equal(r3.status, 400); // wrong format
  });

  it('4. rejects a duplicate SKU for the same owner with a clear message', async () => {
    const r = await create(alice, { ...mouse, name: 'Another Mouse' });
    assert.equal(r.status, 400);
    assert.equal(r.body.message, 'You already have a product with this SKU');
    assert.equal(r.body.errors.sku, 'You already have a product with this SKU');
  });

  it('5. allows the same SKU for a different owner', async () => {
    const r = await create(bob, mouse);
    assert.equal(r.status, 201);
    assert.equal(r.body.product.owner, bob.id);
    ids.bobMouse = r.body.product._id;
  });

  it('validates required fields and money format', async () => {
    const empty = await create(alice, {});
    assert.equal(empty.status, 400);
    ['name', 'category', 'sku', 'sellingPrice'].forEach((f) => assert.ok(empty.body.errors[f], `missing ${f}`));

    for (const bad of [-1, 150.5, '15000', null, 1e12, NaN]) {
      const r = await create(alice, { ...mouse, sku: 'ELE-0001-9', sellingPrice: bad });
      assert.equal(r.status, 400, `sellingPrice ${bad} should be rejected`);
      assert.ok(r.body.errors.sellingPrice);
    }
    const badThreshold = await create(alice, { ...mouse, sku: 'ELE-0001-9', lowStockThreshold: -2 });
    assert.equal(badThreshold.status, 400);
    const badCategory = await create(alice, { ...mouse, sku: 'ELE-0001-9', category: 'Toys' });
    assert.equal(badCategory.status, 400);
  });

  // ---- build a small catalogue for list/search/filter tests ----
  it('6. lists only the logged-in owner\'s products', async () => {
    const extra = [
      { name: 'Blue Notebook', sku: 'STA-1907-2', category: 'Stationery', sellingPrice: 4500, lowStockThreshold: 5 },
      { name: 'Phone Case', sku: 'ACC-0008-3', category: 'Accessories', sellingPrice: 29900, lowStockThreshold: 5 },
      { name: 'Gaming Keyboard', sku: 'ELE-0016-X', category: 'Electronics', sellingPrice: 249900, lowStockThreshold: 3 },
      { name: 'Misc Item', sku: 'OTH-0001-2', category: 'Other', sellingPrice: 1000, lowStockThreshold: 2 },
    ];
    for (const item of extra) {
      const r = await create(alice, item);
      assert.equal(r.status, 201, JSON.stringify(r.body));
      ids[item.sku] = r.body.product._id;
    }
    // Simulate what Phase 3 stock movements will do, straight in the database.
    await Product.updateOne({ _id: ids.mouse }, { quantity: 4 }); // 4 < 5  -> low
    await Product.updateOne({ _id: ids['STA-1907-2'] }, { quantity: 5 }); // 5 = 5  -> NOT low
    await Product.updateOne({ _id: ids['ACC-0008-3'] }, { quantity: 0 }); // 0 < 5  -> low
    await Product.updateOne({ _id: ids['ELE-0016-X'] }, { quantity: 10 }); // 10 > 3 -> not low
    await Product.updateOne({ _id: ids['OTH-0001-2'] }, { quantity: 2 }); // 2 = 2  -> NOT low

    const r = await api('GET', '/api/products', { token: alice.token });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.equal(r.body.count, 6); // mouse, freebie + 4 above
    assert.ok(r.body.products.every((p) => p.owner === alice.id));
    assert.ok(!r.body.products.some((p) => p._id === ids.bobMouse));

    const names = r.body.products.map((p) => p.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));

    const bobList = await api('GET', '/api/products', { token: bob.token });
    assert.equal(bobList.body.count, 1);
  });

  it('7. searches by name and by SKU (case-insensitive, safe with special characters)', async () => {
    const q = (s) => api('GET', `/api/products?search=${encodeURIComponent(s)}`, { token: alice.token });
    assert.deepEqual((await q('mouse')).body.products.map((p) => p.sku), ['ELE-0042-3']);
    assert.equal((await q('NOTEBOOK')).body.count, 1);
    assert.deepEqual((await q('ELE-0016')).body.products.map((p) => p.name), ['Gaming Keyboard']);
    assert.equal((await q('ele-')).body.count, 2); // two ELE- SKUs
    assert.equal((await q('.*')).body.count, 0); // regex characters are NOT interpreted
    assert.equal((await q('(')).status, 200);
    assert.equal((await q('nothing-matches')).body.count, 0);
    assert.equal((await q('')).body.count, 6); // empty search = no filter
    const arr = await api('GET', '/api/products?search[$ne]=x', { token: alice.token });
    assert.equal(arr.status, 400); // object-style query rejected
  });

  it('8. filters by category', async () => {
    const r = await api('GET', '/api/products?category=Electronics', { token: alice.token });
    assert.equal(r.body.count, 2);
    assert.ok(r.body.products.every((p) => p.category === 'Electronics'));
    assert.equal((await api('GET', '/api/products?category=Toys', { token: alice.token })).status, 400);
    assert.equal((await api('GET', '/api/products?category=', { token: alice.token })).body.count, 6);
  });

  it('9. filters low-stock (quantity < threshold, equality is NOT low) and combines filters', async () => {
    const low = await api('GET', '/api/products?lowStock=true', { token: alice.token });
    // Low: mouse (4<5), phone case (0<5), freebie (0<5).
    assert.deepEqual(low.body.products.map((p) => p.sku).sort(), ['ACC-0008-3', 'ELE-0042-3', 'OTH-0100-0']);
    // Equality is NOT low stock: notebook is 5/5 and misc item is 2/2, so both are excluded.
    assert.ok(!low.body.products.some((p) => p.sku === 'STA-1907-2' || p.sku === 'OTH-0001-2'));

    const combo = await api('GET', '/api/products?lowStock=true&category=Electronics', { token: alice.token });
    assert.deepEqual(combo.body.products.map((p) => p.sku), ['ELE-0042-3']);

    const combo2 = await api('GET', '/api/products?lowStock=true&search=case&category=Accessories', { token: alice.token });
    assert.deepEqual(combo2.body.products.map((p) => p.sku), ['ACC-0008-3']);

    const none = await api('GET', '/api/products?lowStock=true&category=Stationery', { token: alice.token });
    assert.equal(none.body.count, 0);

    assert.equal((await api('GET', '/api/products?lowStock=false', { token: alice.token })).body.count, 6);
    assert.equal((await api('GET', '/api/products?lowStock=maybe', { token: alice.token })).status, 400);
  });

  it('gets one product by id', async () => {
    const r = await api('GET', `/api/products/${ids.mouse}`, { token: alice.token });
    assert.equal(r.status, 200);
    assert.equal(r.body.product.name, 'Wireless Mouse');
  });

  it('10. updates product details without touching quantity/stockValue', async () => {
    await Product.updateOne({ _id: ids.mouse }, { stockValue: 400 });
    const r = await api('PUT', `/api/products/${ids.mouse}`, {
      token: alice.token,
      body: { name: 'Wireless Mouse Pro', sellingPrice: 17500, lowStockThreshold: 8 },
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.product.name, 'Wireless Mouse Pro');
    assert.equal(r.body.product.sellingPrice, 17500);
    assert.equal(r.body.product.lowStockThreshold, 8);
    const inDb = await Product.findById(ids.mouse).lean();
    assert.equal(inDb.quantity, 4);
    assert.equal(inDb.stockValue, 400);
    assert.equal(inDb.sku, 'ELE-0042-3');

    const same = await api('PUT', `/api/products/${ids.mouse}`, { token: alice.token, body: { name: 'Wireless Mouse Pro' } });
    assert.equal(same.status, 200); // re-sending the same SKU/name is fine, no false duplicate
    assert.equal((await api('PUT', `/api/products/${ids.mouse}`, { token: alice.token, body: { sku: 'ELE-0042-3' } })).status, 200);

    const empty = await api('PUT', `/api/products/${ids.mouse}`, { token: alice.token, body: {} });
    assert.equal(empty.status, 400);
    const badPrice = await api('PUT', `/api/products/${ids.mouse}`, { token: alice.token, body: { sellingPrice: -5 } });
    assert.equal(badPrice.status, 400);
  });

  it('11. revalidates the SKU when category or SKU changes', async () => {
    const put = (body) => api('PUT', `/api/products/${ids.mouse}`, { token: alice.token, body });

    // category alone: current SKU is ELE-..., new category Stationery -> mismatch
    const a = await put({ category: 'Stationery' });
    assert.equal(a.status, 400);
    assert.match(a.body.errors.sku, /does not match category/);
    assert.equal((await Product.findById(ids.mouse).lean()).category, 'Electronics'); // unchanged

    // sku alone: wrong check digit
    const b = await put({ sku: 'ELE-0042-9' });
    assert.equal(b.status, 400);
    assert.match(b.body.errors.sku, /check digit/i);

    // sku alone: valid format/check digit but wrong prefix for the current category
    const c = await put({ sku: 'STA-0001-3' });
    assert.equal(c.status, 400);
    assert.match(c.body.errors.sku, /does not match category/);

    // sku to one Alice already owns -> duplicate message
    const d = await put({ sku: 'ELE-0016-X' });
    assert.equal(d.status, 400);
    assert.equal(d.body.errors.sku, 'You already have a product with this SKU');

    // invalid category value
    assert.equal((await put({ category: 'Toys' })).status, 400);

    // both changed together to a consistent pair -> OK
    const e = await put({ category: 'Stationery', sku: 'STA-0001-3' });
    assert.equal(e.status, 200);
    assert.equal(e.body.product.category, 'Stationery');
    assert.equal(e.body.product.sku, 'STA-0001-3');

    // changing the category back needs a matching SKU again
    assert.equal((await put({ category: 'Electronics' })).status, 400);
    assert.equal((await put({ category: 'Electronics', sku: 'ELE-0042-3' })).status, 200);
  });

  it('12. another owner\'s product is 404 for get/put/delete, and is left untouched', async () => {
    const before = await Product.findById(ids.mouse).lean();
    const g = await api('GET', `/api/products/${ids.mouse}`, { token: bob.token });
    assert.equal(g.status, 404);
    assert.equal(g.body.success, false);
    const u = await api('PUT', `/api/products/${ids.mouse}`, { token: bob.token, body: { name: 'Hacked' } });
    assert.equal(u.status, 404);
    const d = await api('DELETE', `/api/products/${ids.mouse}`, { token: bob.token });
    assert.equal(d.status, 404);
    const after = await Product.findById(ids.mouse).lean();
    assert.equal(after.name, before.name);
    assert.ok(after);
  });

  it('validates ids: malformed id is 400, unknown id is 404', async () => {
    for (const bad of ['123', 'not-an-id', 'aaaaaaaaaaaa']) { // last one is 12 chars (a classic trap)
      assert.equal((await api('GET', `/api/products/${bad}`, { token: alice.token })).status, 400, bad);
      assert.equal((await api('PUT', `/api/products/${bad}`, { token: alice.token, body: { name: 'x' } })).status, 400);
      assert.equal((await api('DELETE', `/api/products/${bad}`, { token: alice.token })).status, 400);
    }
    const unknown = '64b0000000000000000000aa';
    assert.equal((await api('GET', `/api/products/${unknown}`, { token: alice.token })).status, 404);
  });

  it('14. quantity, stockValue and owner cannot be set through create or update', async () => {
    const c = await create(alice, {
      name: 'Sneaky', sku: 'ACC-0001-8', category: 'Accessories', sellingPrice: 100,
      quantity: 50, stockValue: 9999, owner: bob.id,
    });
    assert.equal(c.status, 400);
    ['quantity', 'stockValue', 'owner'].forEach((f) => assert.ok(c.body.errors[f], `${f} should be refused`));
    assert.equal(await Product.countDocuments({ sku: 'ACC-0001-8' }), 0); // nothing was created

    const before = await Product.findById(ids.mouse).lean();
    for (const field of ['quantity', 'stockValue', 'owner']) {
      const value = field === 'owner' ? bob.id : 999;
      const u = await api('PUT', `/api/products/${ids.mouse}`, { token: alice.token, body: { name: 'Renamed', [field]: value } });
      assert.equal(u.status, 400, field);
      assert.ok(u.body.errors[field]);
    }
    const after = await Product.findById(ids.mouse).lean();
    assert.equal(after.quantity, before.quantity);
    assert.equal(after.stockValue, before.stockValue);
    assert.equal(String(after.owner), alice.id);
    assert.equal(after.name, before.name); // the whole request was refused, not half-applied
  });

  it('13. deleting a product archives it and preserves movements', async () => {
    const owner = alice.id;
    const mk = (product, type = 'in') => ({ product, owner, type, quantity: 1 });
    await Movement.insertMany([
      mk(ids.mouse), mk(ids.mouse), { ...mk(ids.mouse, 'sale'), quantity: -1 },
      mk(ids['STA-1907-2']), // belongs to a different product: must survive
    ]);
    assert.equal(await Movement.countDocuments({ product: ids.mouse }), 3);

    const r = await api('DELETE', `/api/products/${ids.mouse}`, { token: alice.token });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.equal(r.body.archived, true);

    const archived = await Product.findById(ids.mouse).lean();
    assert.equal(archived.archived, true);
    assert.equal(await Product.countDocuments({ _id: ids.mouse, archived: true }), 1);
    assert.equal(await Movement.countDocuments({ product: ids.mouse }), 3);
    assert.equal(await Movement.countDocuments({ product: ids['STA-1907-2'] }), 1);
    assert.equal(await Product.countDocuments({ _id: ids.bobMouse }), 1); // Bob's product untouched

    assert.equal((await api('DELETE', `/api/products/${ids.mouse}`, { token: alice.token })).status, 404); // already gone
    assert.equal((await api('GET', `/api/products/${ids.mouse}`, { token: alice.token })).status, 200);
  });

  it('after deleting, the SKU can be used again by the same owner', async () => {
    const r = await create(alice, mouse);
    assert.equal(r.status, 201);
    ids.mouse = r.body.product._id;
  });

  it('creates and cancels an intra-state GST invoice while maintaining stock', async () => {
    const stockIn = await api('POST', `/api/products/${ids.mouse}/movements`, {
      token: alice.token,
      body: { type: 'in', quantity: 5, unitCost: 100, note: 'Opening stock' },
    });
    assert.equal(stockIn.status, 201);
    assert.equal(stockIn.body.product.quantity, 5);

    const secondProduct = await create(alice, {
      name: 'Invoice Test Notebook',
      sku: 'STA-0001-3',
      category: 'Stationery',
      sellingPrice: 50000,
    });
    assert.equal(secondProduct.status, 201);
    const secondStockIn = await api(
      'POST',
      `/api/products/${secondProduct.body.product._id}/movements`,
      { token: alice.token, body: { type: 'in', quantity: 10, unitCost: 100 } }
    );
    assert.equal(secondStockIn.status, 201);

    const invoice = await api('POST', '/api/invoices', {
      token: alice.token,
      body: {
        customer: { name: 'Test Customer', phone: '9999999999', state: 'Maharashtra' },
        supplyType: 'intra',
        placeOfSupply: 'Maharashtra',
        items: [
          { productId: ids.mouse, quantity: 2, unitPrice: 15000, gstRate: 18 },
          { productId: secondProduct.body.product._id, quantity: 1, unitPrice: 50000, gstRate: 18 },
        ],
      },
    });
    assert.equal(invoice.status, 201);
    assert.equal(invoice.body.invoice.status, 'issued');
    assert.equal(invoice.body.invoice.items.length, 2);
    assert.equal(invoice.body.invoice.items[1].gstRate, 18);
    assert.equal(invoice.body.invoice.items[1].discount, 0);
    assert.equal(invoice.body.invoice.items[1].lineTotal, 59000);
    assert.equal(invoice.body.invoice.discount, 0);
    assert.equal(invoice.body.invoice.taxableAmount, 80000);
    assert.equal(invoice.body.invoice.cgstAmount, 7200);
    assert.equal(invoice.body.invoice.sgstAmount, 7200);
    assert.equal(invoice.body.invoice.grandTotal, 94400);

    const afterSale = await Product.findById(ids.mouse).lean();
    assert.equal(afterSale.quantity, 3);
    const secondProductAfterSale = await Product.findById(secondProduct.body.product._id).lean();
    assert.equal(secondProductAfterSale.quantity, 9);

    const details = await api('GET', `/api/invoices/${invoice.body.invoice._id}`, {
      token: alice.token,
    });
    assert.equal(details.status, 200);
    assert.equal(details.body.invoice.invoiceNumber, invoice.body.invoice.invoiceNumber);
    assert.equal(details.body.invoice.customer.phone, '9999999999');

    const otherOwnerDetails = await api('GET', `/api/invoices/${invoice.body.invoice._id}`, {
      token: bob.token,
    });
    assert.equal(otherOwnerDetails.status, 404);

    const report = await api('GET', '/api/reports/sales', { token: alice.token });
    assert.equal(report.status, 200);
    assert.equal(report.body.report.sales.length, 3);
    assert.equal(report.body.report.totals.taxableAmount, 80000);
    assert.equal(report.body.report.totals.totalGST, 14400);
    assert.equal(report.body.report.totals.totalSales, 94400);
    const discountedSale = report.body.report.sales.find(
      (sale) => sale.product._id === ids.mouse
    );
    assert.equal(discountedSale.taxableAmount, 30000);
    assert.equal(discountedSale.cgst, 2700);
    assert.equal(discountedSale.sgst, 2700);
    assert.equal(discountedSale.taxBreakdownAvailable, true);
    assert.equal(discountedSale.profit, 10000);
    const undiscountedSale = report.body.report.sales.find(
      (sale) => sale.product._id === secondProduct.body.product._id
    );
    assert.equal(undiscountedSale.taxableAmount, 50000);
    assert.equal(undiscountedSale.gstAmount, 9000);
    assert.equal(undiscountedSale.profit, 40000);

    const explicitDiscount = await api('POST', '/api/invoices', {
      token: alice.token,
      body: {
        customer: { name: 'Discount Test Customer' },
        supplyType: 'intra',
        items: [{ productId: ids.mouse, quantity: 1, unitPrice: 15000, discount: 500, gstRate: 18 }],
      },
    });
    assert.equal(explicitDiscount.status, 201);
    assert.equal(explicitDiscount.body.invoice.items[0].discount, 500);
    assert.equal(explicitDiscount.body.invoice.items[0].taxable, 14500);
    assert.equal(explicitDiscount.body.invoice.items[0].lineTotal, 17110);


    const otherOwnerReport = await api('GET', '/api/reports/sales', { token: bob.token });
    assert.equal(otherOwnerReport.body.report.sales.length, 0);

    const movements = await api(
      'GET',
      `/api/movements?productId=${ids.mouse}`,
      { token: alice.token }
    );
    assert.equal(movements.status, 200);
    assert.deepEqual(
      movements.body.movements.map((movement) => movement.type).sort(),
      ['in', 'sale', 'sale']
    );
    const otherOwnerMovements = await api(
      'GET',
      `/api/movements?productId=${ids.mouse}`,
      { token: bob.token }
    );
    assert.equal(otherOwnerMovements.body.count, 0);
    assert.equal(
      (await api('GET', '/api/movements?productId=not-an-id', { token: alice.token })).status,
      400
    );

    const invalidRate = await api('POST', '/api/invoices', {
      token: alice.token,
      body: {
        customer: { name: 'Test Customer' },
        supplyType: 'intra',
        items: [{ productId: ids.mouse, quantity: 1, unitPrice: 10000, gstRate: 101 }],
      },
    });
    assert.equal(invalidRate.status, 400);

    const tooMuch = await api('POST', '/api/invoices', {
      token: alice.token,
      body: {
        customer: { name: 'Test Customer' },
        supplyType: 'inter',
        items: [{ productId: ids.mouse, quantity: 4, unitPrice: 15000 }],
      },
    });
    assert.equal(tooMuch.status, 400);

    const cancelledDiscountInvoice = await api(
      'POST',
      `/api/invoices/${explicitDiscount.body.invoice._id}/cancel`,
      { token: alice.token, body: {} }
    );
    assert.equal(cancelledDiscountInvoice.status, 200);

    const cancelled = await api('POST', `/api/invoices/${invoice.body.invoice._id}/cancel`, {
      token: alice.token,
      body: {},
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.invoice.status, 'cancelled');

    const afterCancel = await Product.findById(ids.mouse).lean();
    assert.equal(afterCancel.quantity, 5);
    const secondProductAfterCancel = await Product.findById(secondProduct.body.product._id).lean();
    assert.equal(secondProductAfterCancel.quantity, 10);
    const reportAfterCancellation = await api('GET', '/api/reports/sales', {
      token: alice.token,
    });
    assert.equal(reportAfterCancellation.body.report.sales.length, 1);
    assert.equal(reportAfterCancellation.body.report.totals.totalSales, 0);

    const dashboardAfterCancellation = await api('GET', '/api/dashboard/stats', { token: alice.token });
    assert.equal(dashboardAfterCancellation.status, 200);
    assert.equal(dashboardAfterCancellation.body.stats.unitsSoldLast7Days, 1);

    const invalidReportDate = await api('GET', '/api/reports/sales?date=2026-02-30', { token: alice.token });
    assert.equal(invalidReportDate.status, 400);
    const pagedMovements = await api('GET', '/api/movements?page=1&limit=2', { token: alice.token });
    assert.equal(pagedMovements.status, 200);
    assert.ok(pagedMovements.body.movements.length <= 2);
    assert.ok(pagedMovements.body.pages >= 1);

    const idempotentBody = {
      customer: { name: 'Idempotent Customer' },
      supplyType: 'intra',
      items: [{ productId: ids.mouse, quantity: 1, unitPrice: 15000, gstRate: 18 }],
    };
    const concurrentKey = 'test-concurrent-key';
    const concurrent = await Promise.all([
      api('POST', '/api/invoices', { token: alice.token, headers: { 'Idempotency-Key': concurrentKey }, body: idempotentBody }),
      api('POST', '/api/invoices', { token: alice.token, headers: { 'Idempotency-Key': concurrentKey }, body: idempotentBody }),
    ]);
    assert.equal(concurrent.filter((result) => result.status === 201).length, 1);
    const success = concurrent.find((result) => result.status === 201);
    assert.equal(concurrent.every((result) => result.body.invoice._id === success.body.invoice._id), true);
  });

  it('Phase 1 still works: login and /api/auth/me', async () => {
    const login = await api('POST', '/api/auth/login', { body: { email: 'alice@example.com', password: 'Secret123' } });
    assert.equal(login.status, 200);
    const me = await api('GET', '/api/auth/me', { token: login.body.token });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'alice@example.com');
    assert.equal('password' in me.body.user, false);
  });

  it('rate limits repeated login attempts', async () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      await api('POST', '/api/auth/login', {
        body: { email: 'rate-limit@example.com', password: 'wrong-password' },
      });
    }
    const blocked = await api('POST', '/api/auth/login', {
      body: { email: 'rate-limit@example.com', password: 'wrong-password' },
    });
    assert.equal(blocked.status, 429);
  });
});
