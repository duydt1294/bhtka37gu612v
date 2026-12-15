'use strict';

const Config = require('../js/config.js');

const DAY_MS = 24 * 60 * 60 * 1000;

function generateId() {
  return 'kh_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function stripMongoInternalId(doc) {
  if (!doc) return null;
  const copy = Object.assign({}, doc);
  delete copy._id;
  return copy;
}

function buildRangeFilter(fromTs, toTs) {
  const cond = {};
  if (typeof fromTs === 'number' && !isNaN(fromTs)) {
    cond.$gte = fromTs;
  }
  if (typeof toTs === 'number' && !isNaN(toTs)) {
    cond.$lte = toTs;
  }
  if (Object.keys(cond).length === 0) {
    return {};
  }
  return { updatedAt: cond };
}

/**
 * Tạo repository thao tác CRUD và xóa theo khoảng thời gian trên MongoDB collection.
 */
function createMongoCustomerRepo(collection, nowFn) {
  const getNow = typeof nowFn === 'function' ? nowFn : () => Date.now();

  async function list() {
    const docs = await collection.find({}).sort({ updatedAt: -1 }).toArray();
    return docs.map(stripMongoInternalId);
  }

  async function getById(id) {
    const doc = await collection.findOne({ id });
    return stripMongoInternalId(doc);
  }

  async function save(customerData) {
    const now = getNow();
    const payload = JSON.parse(JSON.stringify(customerData || {}));
    const stamp = typeof payload.customTimestamp === 'number' ? payload.customTimestamp : now;
    delete payload.customTimestamp;
    delete payload._id;

    if (payload.id) {
      const existing = await collection.findOne({ id: payload.id });
      if (existing) {
        payload.createdAt = existing.createdAt || stamp;
        payload.updatedAt = stamp;
        await collection.updateOne({ id: payload.id }, { $set: payload });
        return payload;
      }
    }

    payload.id = payload.id || generateId();
    payload.createdAt = stamp;
    payload.updatedAt = stamp;
    await collection.insertOne(Object.assign({}, payload));
    return payload;
  }

  async function remove(id) {
    const res = await collection.deleteOne({ id });
    return res.deletedCount > 0;
  }

  async function countByRange(fromTs, toTs) {
    const filter = buildRangeFilter(fromTs, toTs);
    return collection.countDocuments(filter);
  }

  async function removeByRange(fromTs, toTs) {
    const filter = buildRangeFilter(fromTs, toTs);
    const res = await collection.deleteMany(filter);
    const remainingCount = await collection.countDocuments({});
    return {
      removedCount: res.deletedCount || 0,
      remainingCount,
      cleanedAt: getNow()
    };
  }

  async function seedTimelineSamples() {
    const now = getNow();
    const samples = [
      { name: 'Nguyễn Văn Hôm Nay', phone: '0901000001', role: 'khach', daysAgo: 0 },
      { name: 'Trần Thị Trong Tuần', phone: '0901000002', role: 'khach', daysAgo: 3 },
      { name: 'Lê Văn Trong Tháng', phone: '0901000003', role: 'chu', daysAgo: 14 },
      { name: 'Phạm Thị Tháng Trước', phone: '0901000004', role: 'chu', daysAgo: 40 }
    ];

    const created = [];
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const item = Config.createDefaultCustomer();
      item.fullName = s.name;
      item.phone = s.phone;
      item.role = s.role;
      item.customTimestamp = now - s.daysAgo * DAY_MS;
      created.push(await save(item));
    }
    return created;
  }

  async function clearAll() {
    const res = await collection.deleteMany({});
    return res.deletedCount || 0;
  }

  return {
    list,
    getById,
    save,
    remove,
    countByRange,
    removeByRange,
    seedTimelineSamples,
    clearAll,
    buildRangeFilter
  };
}

module.exports = {
  createMongoCustomerRepo,
  buildRangeFilter
};
