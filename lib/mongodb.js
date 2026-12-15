'use strict';

const { MongoClient } = require('mongodb');

const DEFAULT_DB_NAME = 'th1n342hgvtb3';
const DEFAULT_COLLECTION_NAME = 'th1n342hgvtb3';

let cachedPromise = global.__gtestMongoClientPromise || null;

function getMongoConfig() {
  const uri = (process.env.MONGODB_URI || '').trim();
  const dbName = (process.env.MONGODB_DB || DEFAULT_DB_NAME).trim();
  const collectionName = (process.env.MONGODB_COLLECTION || DEFAULT_COLLECTION_NAME).trim();

  if (!uri) {
    const err = new Error('Chưa cấu hình biến môi trường MONGODB_URI.');
    err.statusCode = 503;
    throw err;
  }

  if (uri.indexOf('<db_password>') !== -1) {
    const err = new Error('Vui lòng thay <db_password> bằng mật khẩu thật trong MONGODB_URI.');
    err.statusCode = 503;
    throw err;
  }

  return { uri, dbName, collectionName };
}

/** Kết nối MongoDB và tái sử dụng connection pool trên Vercel Serverless. */
async function getCustomerCollection() {
  const { uri, dbName, collectionName } = getMongoConfig();

  if (!cachedPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 8000
    });
    cachedPromise = client.connect().catch((err) => {
      cachedPromise = null;
      global.__gtestMongoClientPromise = null;
      throw err;
    });
    global.__gtestMongoClientPromise = cachedPromise;
  }

  const client = await cachedPromise;
  const db = client.db(dbName);
  return {
    db,
    dbName,
    collectionName,
    collection: db.collection(collectionName)
  };
}

module.exports = {
  DEFAULT_DB_NAME,
  DEFAULT_COLLECTION_NAME,
  getMongoConfig,
  getCustomerCollection
};
