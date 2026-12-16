'use strict';

try {
  require('dotenv').config();
} catch (_) {
  // Bỏ qua nếu chưa cài dotenv; vẫn đọc được biến môi trường từ hệ thống.
}

const http = require('http');
const fs = require('fs');
const path = require('path');

const customersHandler = require('./api/customers.js');
const healthHandler = require('./api/health.js');
const lotteryHandler = require('./api/lottery.js');

const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT) || 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
};

/** Chỉ phục vụ index.html, css/ và js/ để không lộ .env, server.js, lib/, node_modules/. */
function isPublicPath(pathname) {
  return pathname === '/' || pathname === '/index.html' ||
    /^\/(css|js)\/[A-Za-z0-9._-]+$/.test(pathname);
}

function serveStatic(req, res, pathname) {
  if (!isPublicPath(pathname)) {
    // Các route khác trả về index.html (giống rewrite trên Vercel), không đọc file tùy ý.
    pathname = '/';
  }
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(ROOT_DIR, '.' + safePath);
  const rel = path.relative(ROOT_DIR, resolved);

  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, data) => {
    if (err) {
      fs.readFile(path.join(ROOT_DIR, 'index.html'), (fallbackErr, fallbackData) => {
        if (fallbackErr) {
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(fallbackData);
      });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/api/customers') {
    return customersHandler(req, res);
  }
  if (url.pathname === '/api/health') {
    return healthHandler(req, res);
  }
  if (url.pathname === '/api/lottery') {
    return lotteryHandler(req, res);
  }
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log('GTest server running at http://localhost:' + PORT);
});
