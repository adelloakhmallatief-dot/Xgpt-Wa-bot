'use strict';
// node cross.js make <file> | check <file>
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const backup = require('../backup');
const [mode, file] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xgpt-'));
const data = path.join(dir, 'data');
if (mode === 'make') {
  fs.mkdirSync(data);
  fs.writeFileSync(path.join(data, 'asal.txt'), 'windows');
  fs.writeFileSync(file, backup.create(data, { apiKey: 'sk-win', model: 'm' }, 'password123'));
} else {
  assert.strictEqual(backup.restore(fs.readFileSync(file), data, 'password123').apiKey, 'sk-android');
  assert.strictEqual(fs.readFileSync(path.join(data, 'asal.txt'), 'utf8'), 'android');
  console.log('CADANGAN ANDROID TERBACA DI WINDOWS');
}
