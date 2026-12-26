'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const base = '../../nodejs-project/src';
const { createConnection, normalizePhone } = require(base + '/connection');
const { createMessageHandler } = require(base + '/commands');

const tick = () => new Promise((r) => setTimeout(r, 10));
const closed = (code) => ({ connection: 'close', lastDisconnect: { error: { output: { statusCode: code } } } });

(async () => {
  assert.strictEqual(normalizePhone('0812-3456-7890'), '6281234567890');
  assert.strictEqual(normalizePhone('+62 812 3456 7890'), '6281234567890');
  assert.strictEqual(normalizePhone('abc'), null);

  const sockets = [];
  const creds = { registered: false };
  const baileys = {
    default: () => {
      const s = { ev: new EventEmitter(), end() {}, logout: async () => {},
        requestPairingCode: async () => 'ABCD1234' };
      sockets.push(s);
      return s;
    },
    useMultiFileAuthState: async () => ({ state: { creds, keys: {} }, saveCreds() {} }),
    makeCacheableSignalKeyStore: (k) => k,
    DisconnectReason: { loggedOut: 401, restartRequired: 515, connectionReplaced: 440 },
  };
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'xgpt-')), 'session');
  const log = { info() {}, error() {} };
  const c = createConnection({ dir, log, onMessage() {}, delay: (f) => f(),
    load: async () => ({ baileys, pino: () => ({}) }) });

  assert.strictEqual(c.pair('x'), 'Nomor tidak valid');
  c.pair('08123456789'); await tick();
  sockets[0].ev.emit('connection.update', { qr: 'q' }); await tick();
  assert.strictEqual(c.status().pairingCode, 'ABCD-1234');
  creds.registered = true;
  sockets[0].ev.emit('connection.update', closed(515)); await tick();
  assert.strictEqual(sockets.length, 2); // sambung ulang setelah pairing
  sockets[1].ev.emit('connection.update', { connection: 'open' });
  assert.strictEqual(c.status().whatsapp, 'Tersambung');
  sockets[1].ev.emit('connection.update', closed(401)); await tick();
  assert.ok(c.status().whatsapp.includes('dikeluarkan'));
  assert.strictEqual(sockets.length, 2);

  const data = { received: 0, commands: 0 };
  const store = { get: (k, d) => data[k] ?? d, incr: (k) => { data[k] = (data[k] ?? 0) + 1; } };
  const sent = [];
  await createMessageHandler({ store, log })(
    { key: { remoteJid: 'a@s.whatsapp.net' }, message: { conversation: '/.ping' } },
    { sendMessage: async (j, m) => sent.push(m.text) });
  assert.deepStrictEqual([sent.length, data.received, data.commands], [1, 1, 1]);
  console.log('TES KONEKSI LULUS');
})().catch((e) => { console.error(e); process.exit(1); });
