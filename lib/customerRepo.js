'use strict';

const Config = require('../js/config.js');

const DAY_MS = 24 * 60 * 60 * 1000;

function generateId() {
  return 'kh_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

const ID_PATTERN = /^kh_[a-z0-9]+_[a-z0-9]+$/;
const HIT_RULE_VALUES = Config.HIT_RULE_OPTIONS.map((o) => o.value);

function cleanString(val, maxLen) {
  if (val === null || val === undefined) return '';
  if (typeof val !== 'string' && typeof val !== 'number') return '';
  return String(val).trim().slice(0, maxLen);
}

/**
 * Chỉ giữ lại các trường hợp lệ theo schema để chặn NoSQL injection
 * (ví dụ id dạng object {$ne: null}) và dữ liệu rác do client gửi lên.
 */
function sanitizeCustomer(input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {
    fullName: cleanString(src.fullName, 120),
    phone: cleanString(src.phone, 30),
    role: src.role === 'chu' ? 'chu' : 'khach',
    loaiCo: src.loaiCo === 'thanh_tien' ? 'thanh_tien' : 'ti_le',
    xienMienBac: src.xienMienBac === true,
    tinhUi: src.tinhUi === true,
    regions: {}
  };

  if (typeof src.id === 'string' && ID_PATTERN.test(src.id)) {
    out.id = src.id;
  }

  const srcRegions = src.regions && typeof src.regions === 'object' ? src.regions : {};
  Object.keys(Config.REGION_SCHEMAS).forEach((regionId) => {
    const schema = Config.REGION_SCHEMAS[regionId];
    const defaults = Config.createDefaultRegionConfig(regionId);
    const r = srcRegions[regionId] && typeof srcRegions[regionId] === 'object' ? srcRegions[regionId] : {};
    const co = {};
    const trung = {};
    schema.rates.forEach((rate) => {
      co[rate.key] = r.co && r.co[rate.key] !== undefined ? cleanString(r.co[rate.key], 20) : defaults.co[rate.key];
      trung[rate.key] = r.trung && r.trung[rate.key] !== undefined ? cleanString(r.trung[rate.key], 20) : defaults.trung[rate.key];
    });
    const region = {
      co,
      trung,
      tinhTrungDaThang: HIT_RULE_VALUES.indexOf(r.tinhTrungDaThang) !== -1 ? r.tinhTrungDaThang : defaults.tinhTrungDaThang,
      phanTramTong: r.phanTramTong !== undefined ? cleanString(r.phanTramTong, 20) : defaults.phanTramTong,
      phanTramHoi: r.phanTramHoi !== undefined ? cleanString(r.phanTramHoi, 20) : defaults.phanTramHoi
    };
    if (schema.hasDaXienRule) {
      region.tinhTrungDaXien = HIT_RULE_VALUES.indexOf(r.tinhTrungDaXien) !== -1 ? r.tinhTrungDaXien : defaults.tinhTrungDaXien;
    }
    out.regions[regionId] = region;
  });

  return out;
}

function isValidId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id);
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
    if (!isValidId(id)) return null;
    const doc = await collection.findOne({ id });
    return stripMongoInternalId(doc);
  }

  let indexesReady = null;
  function ensureIndexes() {
    if (!indexesReady && typeof collection.createIndex === 'function') {
      indexesReady = Promise.all([
        collection.createIndex({ id: 1 }, { unique: true }),
        collection.createIndex({ updatedAt: -1 })
      ]).catch(() => { indexesReady = null; });
    }
    return indexesReady || Promise.resolve();
  }

  /**
   * Lưu khách hàng. options.timestamp chỉ dùng nội bộ (seed dữ liệu mẫu),
   * client không thể tự đặt ngày lưu để lách bộ lọc xóa theo thời gian.
   */
  async function save(customerData, options) {
    await ensureIndexes();
    const now = getNow();
    const payload = sanitizeCustomer(customerData);
    const stamp = options && typeof options.timestamp === 'number' ? options.timestamp : now;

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
    if (!isValidId(id)) return false;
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
      created.push(await save(item, { timestamp: now - s.daysAgo * DAY_MS }));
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
  sanitizeCustomer,
  isValidId,
  buildRangeFilter
};
