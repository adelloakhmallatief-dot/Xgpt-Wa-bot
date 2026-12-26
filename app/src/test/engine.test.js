'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');

const base = path.join(__dirname, '../../nodejs-project/src');
const { openStore } = require(base + '/database');
const { createLogger } = require(base + '/logging');
const { createEngine } = require(base + '/engine');
const { serve } = require(base + '/ipc');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xgpt-'));
const log = createLogger();
const store = openStore(dir);
const sock = path.join(dir, 's.sock');
const server = serve(sock, createEngine({ store, log, accounts: { list: () => [], groups: () => 0 } }), log);

const call = (cmd) => new Promise((resolve, reject) => {
  const c = net.connect(sock, () => c.write(JSON.stringify({ cmd }) + '\n'));
  let out = '';
  c.on('data', (d) => { out += d; });
  c.on('end', () => resolve(JSON.parse(out)));
  c.on('error', reject);
});

server.on('listening', async () => {
  assert.strictEqual((await call('status')).state, 'ONLINE');
  assert.strictEqual((await call('pause')).state, 'PAUSED');
  assert.strictEqual((await call('resume')).state, 'ONLINE');
  assert.ok((await call('x')).error);
  log.info('key sk-or-v1-abcdefgh12345678');
  assert.ok(!log.recent().join().includes('abcdefgh'));
  server.close();
  store.close();
  console.log('SEMUA TES LULUS');
});
