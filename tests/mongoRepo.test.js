'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../js/config.js');
const { createMongoCustomerRepo, buildRangeFilter } = require('../lib/customerRepo.js');
const { getMongoConfig } = require('../lib/mongodb.js');

/** Giả lập tối thiểu các hàm MongoDB Collection để test logic repository không cần mạng. */
function createMockMongoCollection() {
  const docs = [];

  function matchesFilter(doc, filter) {
    if (!filter || Object.keys(filter).length === 0) return true;
    if (filter.id !== undefined) return doc.id === filter.id;
    if (filter.updatedAt) {
      if (filter.updatedAt.$gte !== undefined && doc.updatedAt < filter.updatedAt.$gte) return false;
      if (filter.updatedAt.$lte !== undefined && doc.updatedAt > filter.updatedAt.$lte) return false;
    }
    return true;
  }

  return {
    find(filter) {
      let result = docs.filter((d) => matchesFilter(d, filter));
      return {
        sort(spec) {
          if (spec && spec.updatedAt === -1) {
            result = result.slice().sort((a, b) => b.updatedAt - a.updatedAt);
          }
          return {
            async toArray() {
              return result.map((d) => Object.assign({ _id: 'mock_oid_' + d.id }, d));
            }
          };
        }
      };
    },
    async findOne(filter) {
      const found = docs.find((d) => matchesFilter(d, filter));
      return found ? Object.assign({ _id: 'mock_oid_' + found.id }, found) : null;
    },
    async insertOne(doc) {
      docs.push(Object.assign({}, doc));
      return { acknowledged: true };
    },
    async updateOne(filter, update) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx >= 0 && update && update.$set) {
        docs[idx] = Object.assign({}, docs[idx], update.$set);
        return { matchedCount: 1, modifiedCount: 1 };
      }
      return { matchedCount: 0, modifiedCount: 0 };
    },
    async deleteOne(filter) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter));
      if (idx >= 0) {
        docs.splice(idx, 1);
        return { deletedCount: 1 };
      }
      return { deletedCount: 0 };
    },
    async deleteMany(filter) {
      let deletedCount = 0;
      for (let i = docs.length - 1; i >= 0; i--) {
        if (matchesFilter(docs[i], filter)) {
          docs.splice(i, 1);
          deletedCount++;
        }
      }
      return { deletedCount };
    },
    async countDocuments(filter) {
      return docs.filter((d) => matchesFilter(d, filter)).length;
    }
  };
}

test('buildRangeFilter constructs MongoDB updatedAt query cleanly', () => {
  assert.deepEqual(buildRangeFilter(null, null), {});
  assert.deepEqual(buildRangeFilter(100, 200), { updatedAt: { $gte: 100, $lte: 200 } });
  assert.deepEqual(buildRangeFilter(null, 500), { updatedAt: { $lte: 500 } });
});

test('getMongoConfig defaults database and collection to th1n342hgvtb3 and rejects placeholder', () => {
  const prevUri = process.env.MONGODB_URI;
  const prevDb = process.env.MONGODB_DB;
  const prevCol = process.env.MONGODB_COLLECTION;

  try {
    delete process.env.MONGODB_DB;
    delete process.env.MONGODB_COLLECTION;
    process.env.MONGODB_URI = 'mongodb+srv://duydemo1294:<db_password>@duydt19.ayap1vy.mongodb.net/';
    assert.throws(() => getMongoConfig(), /<db_password>/);

    process.env.MONGODB_URI = 'mongodb+srv://duydemo1294:realpass@duydt19.ayap1vy.mongodb.net/';
    const cfg = getMongoConfig();
    assert.equal(cfg.dbName, 'th1n342hgvtb3');
    assert.equal(cfg.collectionName, 'th1n342hgvtb3');
  } finally {
    if (prevUri === undefined) delete process.env.MONGODB_URI; else process.env.MONGODB_URI = prevUri;
    if (prevDb === undefined) delete process.env.MONGODB_DB; else process.env.MONGODB_DB = prevDb;
    if (prevCol === undefined) delete process.env.MONGODB_COLLECTION; else process.env.MONGODB_COLLECTION = prevCol;
  }
});

test('MongoDB repository supports CRUD, seed, range count, and range delete', async () => {
  let fakeNow = new Date(2026, 11, 15, 12, 0, 0).getTime();
  const repo = createMongoCustomerRepo(createMockMongoCollection(), () => fakeNow);

  const draft = Config.createDefaultCustomer();
  draft.fullName = 'Khách Mongo';
  draft.phone = '0911223344';
  const saved = await repo.save(draft);

  assert.ok(saved.id);
  assert.equal('_id' in saved, false);

  const list = await repo.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].fullName, 'Khách Mongo');
  assert.equal('_id' in list[0], false);

  await repo.seedTimelineSamples();
  const seededList = await repo.list();
  assert.equal(seededList.length, 5);

  const dayMs = 24 * 60 * 60 * 1000;
  const olderCount = await repo.countByRange(0, fakeNow - 30 * dayMs);
  assert.equal(olderCount, 1);

  const removed = await repo.removeByRange(0, fakeNow - 30 * dayMs);
  assert.equal(removed.removedCount, 1);
  assert.equal(removed.remainingCount, 4);

  await repo.clearAll();
  assert.equal((await repo.list()).length, 0);
});
