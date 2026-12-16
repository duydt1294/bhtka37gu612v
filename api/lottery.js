'use strict';

const { fetchLotteryResults } = require('../lib/lotteryRss.js');

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { ok: false, error: 'Chỉ hỗ trợ GET' });
  }

  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const region = (url.searchParams.get('region') || 'mnam').toLowerCase();
    const date = (url.searchParams.get('date') || '').trim();
    const data = await fetchLotteryResults(region, date);
    return sendJson(res, 200, Object.assign({ ok: true }, data));
  } catch (err) {
    console.error('[api/lottery]', err && err.message ? err.message : err);
    return sendJson(res, err.statusCode || 502, {
      ok: false,
      error: err.message || 'Không lấy được kết quả xổ số từ RSS.'
    });
  }
};
