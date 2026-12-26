'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const base = '../../nodejs-project/src';
const { createAccounts } = require(base + '/accounts');
const { createMessageHandler } = require(base + '/commands');

const data = {};
const store = {
  get: (k, d) => (k in data ? data[k] : d),
  set: (k, v) => { data[k] = v; },
  incr: (k) => { data[k] = (data[k] ?? 0) + 1; },
};
const log = { info() {}, error() {} };
const phones = ['628111111111', '628222222222'];
const made = {};
const connect = ({ dir, onMessage }) => {
  const phone = path.basename(dir);
  const sock = { user: { id: phone + '@s.whatsapp.net' }, sent: [],
    sendMessage: async (j, m) => sock.sent.push(m.text),
    groupMetadata: async () => ({ participants: phones.map((p) => ({ id: p + '@s.whatsapp.net' })) }) };
  made[phone] = { sock, onMessage };
  return { pair: () => null, resume() {}, logout() {}, socket: () => sock,
    status: () => ({ whatsapp: 'Tersambung', pairingCode: '' }) };
};
const accounts = createAccounts({
  root: fs.mkdtempSync(path.join(os.tmpdir(), 'xgpt-')), store, log, connect,
  setup: ({ store, log, phone, peers }) => ({ onMessage: createMessageHandler({ store, log, phone, peers }) }),
});

(async () => {
  assert.strictEqual(accounts.pair('08111111111'), null);
  assert.strictEqual(accounts.pair(phones[1]), null);
  assert.strictEqual(accounts.list().length, 2);
  const say = async (from, text) => {
    for (const p of phones) {
      const { sock, onMessage } = made[p];
      await onMessage({ key: { remoteJid: 'g@g.us', fromMe: from === p,
        participant: from + '@s.whatsapp.net' }, message: { conversation: text } }, sock);
    }
    return phones.map((p) => made[p].sock.sent.splice(0).length);
  };
  assert.deepStrictEqual(await say('628999999999', './ping'), [1, 0]); // hanya satu yang membalas
  assert.deepStrictEqual(await say(phones[1], './ping'), [0, 1]); // pemilik dilayani nomornya sendiri
  await say(phones[0], './oadmin on');
  assert.strictEqual(data[`acc:${phones[0]}:ownerOnly`], true);
  assert.strictEqual(data[`acc:${phones[1]}:ownerOnly`], undefined); // pengaturan terpisah
  for (let i = 3; i <= 5; i++) assert.strictEqual(accounts.pair('62800000000' + i), null);
  assert.ok(accounts.pair('628000000009').includes('Maksimal'));
  assert.strictEqual(accounts.logout(phones[0]), null);
  assert.strictEqual(accounts.list().length, 4);
  console.log('TES MULTI NOMOR LULUS');
})().catch((e) => { console.error(e); process.exit(1); });
