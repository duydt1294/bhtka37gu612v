'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../js/config.js');
const Storage = require('../js/storage.js');

test('default customer matches 3 regional schemas accurately', () => {
  const customer = Config.createDefaultCustomer();

  assert.equal(customer.role, 'khach');
  assert.equal(customer.loaiCo, 'ti_le');
  assert.equal(customer.xienMienBac, false);
  assert.equal(customer.tinhUi, false);

  assert.equal(Config.REGION_SCHEMAS.mnam.rates.length, 9);
  assert.equal(customer.regions.mnam.co['2c_dat'], '0.75');
  assert.equal(customer.regions.mnam.trung['2c_dat'], '700');
  assert.equal(customer.regions.mnam.tinhTrungDaThang, 'ky_ruoi');
  assert.equal(customer.regions.mnam.tinhTrungDaXien, 'nhieu_cap');

  assert.equal(Config.REGION_SCHEMAS.mbac.rates.length, 8);
  assert.equal(customer.regions.mbac.co['2c_8lo'], '0.75');
  assert.equal(customer.regions.mbac.trung['2c_da'], '650');
  assert.equal(customer.regions.mbac.tinhTrungDaThang, 'nhieu_cap');
  assert.equal('tinhTrungDaXien' in customer.regions.mbac, false);
});

test('does NOT auto-delete old records on list or save', () => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  let fakeNow = new Date(2026, 10, 1, 10, 0, 0).getTime(); // 01/11/2026
  const store = Storage.createCustomerStore({
    adapter: Storage.createMemoryAdapter(),
    now: () => fakeNow
  });

  const c1 = Config.createDefaultCustomer();
  c1.fullName = 'Khách Cũ 45 Ngày';
  store.save(c1);

  fakeNow += 45 * DAY_MS; // 45 ngày sau
  const records = store.list();
  assert.equal(records.length, 1);
  assert.equal(records[0].fullName, 'Khách Cũ 45 Ngày');
});

test('deletes records by custom from-date to-date range', () => {
  // Mốc hiện tại: Thứ Ba 15/12/2026
  const now = new Date(2026, 11, 15, 16, 0, 0).getTime();
  const store = Storage.createCustomerStore({
    adapter: Storage.createMemoryAdapter(),
    now: () => now
  });

  const saveAt = (name, year, monthIndex, day) => {
    const c = Config.createDefaultCustomer();
    c.fullName = name;
    c.customTimestamp = new Date(year, monthIndex, day, 12, 0, 0).getTime();
    return store.save(c);
  };

  saveAt('Ngày 01/12', 2026, 11, 1);
  saveAt('Ngày 10/12', 2026, 11, 10);
  saveAt('Ngày 15/12', 2026, 11, 15);

  const count = store.countByRange(
    Storage.parseLocalDateBoundary('2026-12-09', false),
    Storage.parseLocalDateBoundary('2026-12-12', true)
  );
  assert.equal(count, 1);

  const res = store.removeByDateStrings('2026-12-09', '2026-12-12');
  assert.equal(res.removedCount, 1);
  assert.equal(res.remainingCount, 2);

  const names = store.list().map((r) => r.fullName);
  assert.deepEqual(names, ['Ngày 15/12', 'Ngày 01/12']);
});

test('deletes records by week and month presets accurately', () => {
  // Thứ Tư 16/12/2026 (Thứ 2 đầu tuần là 14/12/2026)
  const now = new Date(2026, 11, 16, 15, 0, 0).getTime();
  const DAY_MS = 24 * 60 * 60 * 1000;

  const store = Storage.createCustomerStore({
    adapter: Storage.createMemoryAdapter(),
    now: () => now
  });

  const addDaysAgo = (name, daysAgo) => {
    const c = Config.createDefaultCustomer();
    c.fullName = name;
    c.customTimestamp = now - daysAgo * DAY_MS;
    store.save(c);
  };

  addDaysAgo('Hôm nay (16/12)', 0);
  addDaysAgo('Thứ 2 tuần này (14/12)', 2);
  addDaysAgo('Trong tháng này nhưng tuần trước (05/12)', 11);
  addDaysAgo('Tháng trước (>30 ngày)', 40);

  // 1. Xóa cũ hơn 1 tháng -> xóa bản ghi 40 ngày trước, còn 3
  let res = store.removeByPreset('older_than_month');
  assert.equal(res.removedCount, 1);
  assert.equal(res.remainingCount, 3);

  // 2. Xóa tuần này (từ 14/12 đến 16/12) -> xóa 2 bản ghi (16/12 và 14/12), còn bản ghi 05/12
  res = store.removeByPreset('this_week');
  assert.equal(res.removedCount, 2);
  assert.equal(res.remainingCount, 1);
  assert.equal(store.list()[0].fullName, 'Trong tháng này nhưng tuần trước (05/12)');

  // 3. Xóa cũ hơn 1 tuần -> xóa bản ghi 05/12 (11 ngày trước), còn 0
  res = store.removeByPreset('older_than_week');
  assert.equal(res.removedCount, 1);
  assert.equal(store.list().length, 0);
});
