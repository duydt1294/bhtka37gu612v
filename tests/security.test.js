'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { sanitizeCustomer, isValidId } = require('../lib/customerRepo.js');

test('sanitizeCustomer blocks NoSQL operator injection and unknown fields', () => {
  const dirty = {
    id: { $ne: null },
    fullName: { $gt: '' },
    phone: '0901234567',
    role: 'admin',
    isAdmin: true,
    $where: 'sleep(1000)',
    customTimestamp: 0,
    regions: { mnam: { co: { '2c_lo': '0.8', '$evil': '1' }, tinhTrungDaThang: 'hack' } }
  };
  const clean = sanitizeCustomer(dirty);

  assert.equal('id' in clean, false);
  assert.equal(clean.fullName, '');
  assert.equal(clean.role, 'khach');
  assert.equal('isAdmin' in clean, false);
  assert.equal('$where' in clean, false);
  assert.equal('customTimestamp' in clean, false);
  assert.equal(clean.regions.mnam.co['2c_lo'], '0.8');
  assert.equal('$evil' in clean.regions.mnam.co, false);
  assert.equal(clean.regions.mnam.tinhTrungDaThang, 'ky_ruoi');
  assert.equal('tinhTrungDaXien' in clean.regions.mbac, false);
});

test('isValidId only accepts generated id format', () => {
  assert.equal(isValidId('kh_mj1abc_x9y8z'), true);
  assert.equal(isValidId({ $ne: null }), false);
  assert.equal(isValidId('abc'), false);
});

test('local server does not expose source, env, or node_modules files', async () => {
  const port = '3127';
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: port, MONGODB_URI: '' })
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server start timeout')), 3000);
      proc.stdout.on('data', (chunk) => {
        if (String(chunk).includes('running at')) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    const base = 'http://127.0.0.1:' + port;

    for (const p of ['/.env', '/.env.example', '/server.js', '/lib/mongodb.js', '/package.json', '/node_modules/mongodb/package.json']) {
      const text = await (await fetch(base + p)).text();
      assert.ok(text.indexOf('<!DOCTYPE html>') === 0, p + ' must not leak file content');
    }

    assert.equal((await fetch(base + '/css/styles.css')).status, 200);
    assert.equal((await fetch(base + '/js/app.js')).status, 200);
  } finally {
    proc.kill();
  }
});
