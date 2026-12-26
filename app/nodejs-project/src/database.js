'use strict';
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite'); // bawaan Node, tanpa native addon

function openStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'xgpt.db'));
  db.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  const getQ = db.prepare('SELECT v FROM kv WHERE k = ?');
  const setQ = db.prepare(
    'INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v');
  const get = (k, def) => {
    const row = getQ.get(k);
    return row ? JSON.parse(row.v) : def;
  };
  const set = (k, v) => { setQ.run(k, JSON.stringify(v)); };
  return { get, set, incr: (k) => set(k, get(k, 0) + 1), close: () => db.close() };
}
module.exports = { openStore };
