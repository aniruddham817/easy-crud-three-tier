'use strict';

/**
 * Easy CRUD API — plain Node.js http server, no web framework.
 *
 *   GET    /health          service + storage status
 *   GET    /api/items       list items
 *   POST   /api/items       create an item   { "name": "...", "description": "..." }
 *   GET    /api/items/:id   get one item
 *   PUT    /api/items/:id   update an item
 *   DELETE /api/items/:id   delete an item
 */

const http = require('node:http');
const db = require('./db');

const PORT = Number(process.env.PORT || 3000);

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function validateItem(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!name) return { error: 'Field "name" is required' };
  if (name.length > 255) return { error: 'Field "name" must be 255 characters or fewer' };
  return { value: { name, description } };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'OPTIONS') return sendJson(res, 204, {});

  try {
    if (req.method === 'GET' && path === '/health') {
      return sendJson(res, 200, { status: 'ok', storage: db.storageMode() });
    }

    if (path === '/api/items' && req.method === 'GET') {
      return sendJson(res, 200, { items: await db.listItems() });
    }

    if (path === '/api/items' && req.method === 'POST') {
      const { value, error } = validateItem(await readJsonBody(req));
      if (error) return sendJson(res, 400, { error });
      return sendJson(res, 201, { item: await db.createItem(value) });
    }

    const itemMatch = path.match(/^\/api\/items\/(\d+)$/);
    if (itemMatch) {
      const id = Number(itemMatch[1]);

      if (req.method === 'GET') {
        const item = await db.getItem(id);
        return item
          ? sendJson(res, 200, { item })
          : sendJson(res, 404, { error: 'Item not found' });
      }

      if (req.method === 'PUT') {
        const { value, error } = validateItem(await readJsonBody(req));
        if (error) return sendJson(res, 400, { error });
        const item = await db.updateItem(id, value);
        return item
          ? sendJson(res, 200, { item })
          : sendJson(res, 404, { error: 'Item not found' });
      }

      if (req.method === 'DELETE') {
        const deleted = await db.deleteItem(id);
        return deleted
          ? sendJson(res, 200, { deleted: true, id })
          : sendJson(res, 404, { error: 'Item not found' });
      }
    }

    return sendJson(res, 404, { error: 'Route not found' });
  } catch (err) {
    console.error('[api]', err.message);
    return sendJson(res, 500, { error: 'Internal server error' });
  }
});

async function start() {
  await db.init();
  server.listen(PORT, () => {
    console.log(`[api] Easy CRUD backend listening on port ${PORT} (storage: ${db.storageMode()})`);
  });
}

if (require.main === module) {
  start();
}

module.exports = server;
