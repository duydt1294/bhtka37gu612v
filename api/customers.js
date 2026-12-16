'use strict';

const { getCustomerCollection } = require('../lib/mongodb.js');
const { createMongoCustomerRepo } = require('../lib/customerRepo.js');

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function parseQuery(req) {
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams;
}

function parseOptionalNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Dữ liệu gửi lên quá lớn'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(new Error('JSON không hợp lệ'));
      }
    });
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  try {
    const { collection } = await getCustomerCollection();
    const repo = createMongoCustomerRepo(collection);
    const params = parseQuery(req);
    const action = params.get('action') || '';

    if (req.method === 'GET') {
      if (action === 'count') {
        const fromTs = parseOptionalNumber(params.get('fromTs'));
        const toTs = parseOptionalNumber(params.get('toTs'));
        const count = await repo.countByRange(fromTs, toTs);
        return sendJson(res, 200, { ok: true, count });
      }

      const id = params.get('id');
      if (id) {
        const customer = await repo.getById(id);
        return sendJson(res, 200, { ok: true, customer });
      }

      const records = await repo.list();
      return sendJson(res, 200, {
        ok: true,
        records
      });
    }

    if (req.method === 'POST') {
      if (action === 'seed') {
        // Trên Vercel (production) chỉ cho tạo dữ liệu mẫu khi bật ALLOW_SEED=true.
        if (process.env.VERCEL && process.env.ALLOW_SEED !== 'true') {
          return sendJson(res, 403, { ok: false, error: 'Tạo dữ liệu mẫu đã bị tắt trên môi trường production' });
        }
        const created = await repo.seedTimelineSamples();
        return sendJson(res, 200, { ok: true, createdCount: created.length, records: created });
      }

      const body = await readBody(req);
      const customer = body && body.customer ? body.customer : body;
      if (!customer || typeof customer !== 'object' || !String(customer.fullName || '').trim()) {
        return sendJson(res, 400, { ok: false, error: 'Thiếu Họ tên khách hàng' });
      }

      const saved = await repo.save(customer);
      return sendJson(res, 200, { ok: true, customer: saved });
    }

    if (req.method === 'DELETE') {
      if (action === 'all') {
        const removedCount = await repo.clearAll();
        return sendJson(res, 200, { ok: true, removedCount });
      }

      if (action === 'range') {
        const fromTs = parseOptionalNumber(params.get('fromTs'));
        const toTs = parseOptionalNumber(params.get('toTs'));
        const result = await repo.removeByRange(fromTs, toTs);
        return sendJson(res, 200, Object.assign({ ok: true }, result));
      }

      const id = params.get('id');
      if (!id) {
        return sendJson(res, 400, { ok: false, error: 'Thiếu id khách hàng cần xóa' });
      }
      const deleted = await repo.remove(id);
      return sendJson(res, 200, { ok: true, deleted });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return sendJson(res, 405, { ok: false, error: 'Method không được hỗ trợ' });
  } catch (err) {
    console.error('[api/customers]', err && err.message ? err.message : err);
    const status = err.statusCode || 500;
    const message = status >= 400 && status < 500
      ? (err.message || 'Yêu cầu không hợp lệ')
      : 'Không thể kết nối dịch vụ lưu trữ.';
    return sendJson(res, status, {
      ok: false,
      error: message
    });
  }
};
