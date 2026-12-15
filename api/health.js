'use strict';

const { getCustomerCollection, DEFAULT_DB_NAME, DEFAULT_COLLECTION_NAME } = require('../lib/mongodb.js');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const { db, dbName, collectionName } = await getCustomerCollection();
    await db.command({ ping: 1 });
    res.statusCode = 200;
    res.end(JSON.stringify({
      ok: true,
      storage: 'mongodb',
      database: dbName,
      collection: collectionName
    }));
  } catch (err) {
    res.statusCode = err.statusCode || 500;
    res.end(JSON.stringify({
      ok: false,
      storage: 'mongodb',
      database: process.env.MONGODB_DB || DEFAULT_DB_NAME,
      collection: process.env.MONGODB_COLLECTION || DEFAULT_COLLECTION_NAME,
      error: err.message || 'Không thể kết nối MongoDB'
    }));
  }
};
