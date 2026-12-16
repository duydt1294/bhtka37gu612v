'use strict';

const { getCustomerCollection } = require('../lib/mongodb.js');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const { db } = await getCustomerCollection();
    await db.command({ ping: 1 });
    res.statusCode = 200;
    res.end(JSON.stringify({
      ok: true,
      status: 'ready'
    }));
  } catch (err) {
    console.error('[api/health]', err && err.message ? err.message : err);
    res.statusCode = err.statusCode || 503;
    res.end(JSON.stringify({
      ok: false,
      error: 'Dịch vụ lưu trữ tạm thời chưa sẵn sàng.'
    }));
  }
};
