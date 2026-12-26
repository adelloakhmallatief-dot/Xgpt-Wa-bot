'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const backup = require('../backup');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xgpt-'));
const from = path.join(root, 'a');
fs.mkdirSync(path.join(from, 'sessions/628'), { recursive: true });
fs.writeFileSync(path.join(from, 'sessions/628/creds.json'), 'rahasia');
const file = backup.create(from, { apiKey: 'sk', model: 'm' }, 'password123');
const to = path.join(root, 'b');
assert.throws(() => backup.restore(file, to, 'salahsalah'), /Password salah/);
assert.deepStrictEqual(backup.restore(file, to, 'password123'), { apiKey: 'sk', model: 'm' });
assert.strictEqual(fs.readFileSync(path.join(to, 'sessions/628/creds.json'), 'utf8'), 'rahasia');
console.log('TES CADANGAN WINDOWS LULUS');
