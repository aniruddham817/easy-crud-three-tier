'use strict';

/**
 * Data layer for Easy CRUD.
 *
 * Uses MySQL when it is reachable (configuration comes entirely from
 * environment variables). If MySQL is absent — for example when running
 * the API on its own for a quick local test — it falls back to an
 * in-memory store so the CRUD endpoints still work. The fallback is
 * reported on /health so it is never silent.
 */

const config = {
  host: process.env.DB_HOST || 'db',
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || 'easy_crud',
  user: process.env.DB_USER || 'easy_crud_user',
  password: process.env.DB_PASSWORD || '',
};

let pool = null;
let mode = 'memory';

// In-memory fallback store.
let nextId = 3;
const memoryItems = [
  { id: 1, name: 'Welcome to Easy CRUD', description: 'Seeded in-memory item. Start MySQL for persistent data.' },
  { id: 2, name: 'Try the API', description: 'POST /api/items to create your own item.' },
];

async function init() {
  let mysql;
  try {
    mysql = require('mysql2/promise');
  } catch {
    console.warn('[db] mysql2 driver not installed — using in-memory fallback');
    return mode;
  }

  try {
    pool = mysql.createPool({
      ...config,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 5000,
    });
    await pool.query(
      `CREATE TABLE IF NOT EXISTS items (
         id INT AUTO_INCREMENT PRIMARY KEY,
         name VARCHAR(255) NOT NULL,
         description TEXT,
         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
         updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
       ) ENGINE=InnoDB`
    );
    mode = 'mysql';
    console.log(`[db] connected to MySQL at ${config.host}:${config.port}/${config.database}`);
  } catch (err) {
    pool = null;
    mode = 'memory';
    console.warn(`[db] MySQL unavailable (${err.code || err.message}) — using in-memory fallback`);
  }
  return mode;
}

function storageMode() {
  return mode;
}

async function listItems() {
  if (mode === 'mysql') {
    const [rows] = await pool.query(
      'SELECT id, name, description, created_at, updated_at FROM items ORDER BY id DESC'
    );
    return rows;
  }
  return [...memoryItems].sort((a, b) => b.id - a.id);
}

async function getItem(id) {
  if (mode === 'mysql') {
    const [rows] = await pool.query(
      'SELECT id, name, description, created_at, updated_at FROM items WHERE id = ?',
      [id]
    );
    return rows[0] || null;
  }
  return memoryItems.find((item) => item.id === id) || null;
}

async function createItem({ name, description }) {
  if (mode === 'mysql') {
    const [result] = await pool.query(
      'INSERT INTO items (name, description) VALUES (?, ?)',
      [name, description || null]
    );
    return getItem(result.insertId);
  }
  const item = { id: nextId++, name, description: description || '' };
  memoryItems.push(item);
  return item;
}

async function updateItem(id, { name, description }) {
  if (mode === 'mysql') {
    const [result] = await pool.query(
      'UPDATE items SET name = ?, description = ? WHERE id = ?',
      [name, description || null, id]
    );
    if (result.affectedRows === 0) return null;
    return getItem(id);
  }
  const item = memoryItems.find((entry) => entry.id === id);
  if (!item) return null;
  item.name = name;
  item.description = description || '';
  return item;
}

async function deleteItem(id) {
  if (mode === 'mysql') {
    const [result] = await pool.query('DELETE FROM items WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }
  const index = memoryItems.findIndex((entry) => entry.id === id);
  if (index === -1) return false;
  memoryItems.splice(index, 1);
  return true;
}

module.exports = { init, storageMode, listItems, getItem, createItem, updateItem, deleteItem };
