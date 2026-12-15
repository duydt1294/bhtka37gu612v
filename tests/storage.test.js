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

  // M.NAM & M.TRUNG có 9 loại cược và có cả tính trúng Đá xiên
  assert.equal(Config.REGION_SCHEMAS.mnam.rates.length, 9);
  assert.equal(customer.regions.mnam.co['2c_dat'], '0.75');
  assert.equal(customer.regions.mnam.trung['2c_dat'], '700');
  assert.equal(customer.regions.mnam.tinhTrungDaThang, 'ky_ruoi');
  assert.equal(customer.regions.mnam.tinhTrungDaXien, 'nhieu_cap');

  // M.BẮC có 8 loại cược (2C 8lô, 2C Đá) và không có tính trúng Đá xiên
  assert.equal(Config.REGION_SCHEMAS.mbac.rates.length, 8);
  assert.equal(customer.regions.mbac.co['2c_8lo'], '0.75');
  assert.equal(customer.regions.mbac.trung['2c_da'], '650');
  assert.equal(customer.regions.mbac.tinhTrungDaThang, 'nhieu_cap');
  assert.equal('tinhTrungDaXien' in customer.regions.mbac, false);
});

test('saves, lists, updates, and deletes customer records', () => {
  let fakeNow = 1_700_000_000_000;
  const store = Storage.createCustomerStore({
    adapter: Storage.createMemoryAdapter(),
    now: () => fakeNow
  });

  const draft = Config.createDefaultCustomer();
  draft.fullName = 'Nguyễn Văn A';
  draft.phone = '0901234567';
  draft.regions.mnam.trung['4c'] = '6000';

  const saved = store.save(draft);
  assert.ok(saved.id);
  assert.equal(saved.createdAt, fakeNow);
  assert.equal(saved.expiresAt, fakeNow + Config.RETENTION_MS);

  const list = store.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].regions.mnam.trung['4c'], '6000');

  // Cập nhật sau 5 ngày -> gia hạn TTL thêm 30 ngày mới
  fakeNow += 5 * 24 * 60 * 60 * 1000;
  saved.role = 'chu';
  const updated = store.save(saved);
  assert.equal(updated.role, 'chu');
  assert.equal(updated.updatedAt, fakeNow);
  assert.equal(updated.expiresAt, fakeNow + Config.RETENTION_MS);

  const removed = store.remove(saved.id);
  assert.equal(removed, true);
  assert.equal(store.list().length, 0);
});

test('automatically purges records older than 30 days (1 month)', () => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  let fakeNow = 1_700_000_000_000;
  const store = Storage.createCustomerStore({
    adapter: Storage.createMemoryAdapter(),
    now: () => fakeNow
  });

  const c1 = Config.createDefaultCustomer();
  c1.fullName = 'Khách Ngày 0';
  store.save(c1);

  // Tiến tới ngày thứ 20, thêm Khách Ngày 20
  fakeNow += 20 * DAY_MS;
  const c2 = Config.createDefaultCustomer();
  c2.fullName = 'Khách Ngày 20';
  store.save(c2);

  // Tại ngày thứ 30 (chưa vượt quá 30 ngày): cả 2 vẫn còn
  fakeNow += 10 * DAY_MS;
  assert.equal(store.list().length, 2);

  // Vượt sang ngày 30 + 1 giây: Khách Ngày 0 tự động bị xóa, Khách Ngày 20 vẫn giữ
  fakeNow += 1000;
  const remaining = store.list();
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].fullName, 'Khách Ngày 20');

  // Sau 31 ngày nữa: Khách Ngày 20 cũng hết hạn và bị xóa sạch
  fakeNow += 31 * DAY_MS;
  const cleanupResult = store.purgeExpired();
  assert.equal(cleanupResult.removedCount, 1);
  assert.equal(store.list().length, 0);
});
