'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const base = '../../nodejs-project/src';
const { createMessageHandler, suggest } = require(base + '/commands');
const { createStreaks, quota, required, REMINDER } = require(base + '/streak');
const { createMedia } = require(base + '/media');
const { createAI } = require(base + '/ai');

const data = {};
const store = {
  get: (k, d) => (k in data ? JSON.parse(data[k]) : d),
  set: (k, v) => { data[k] = JSON.stringify(v); },
  incr: (k) => store.set(k, store.get(k, 0) + 1),
};
const log = { info() {}, error() {} };
let time = Date.parse('2026-01-01T03:00:00Z'); // 10:00 WIB
const now = () => time;
const HOUR = 3600000;

const G = 'x@g.us';
const sent = [];
const actions = [];
const people = [
  { id: 'bot@lid', admin: 'admin' }, { id: 'creator@lid', admin: 'superadmin' },
  { id: 'adm@lid', admin: 'admin' }, { id: 'a@lid' }, { id: 'b@lid' },
];
let subject = 'Grup Santai';
const sock = {
  user: { id: 'bot:3@s.whatsapp.net', lid: 'bot:3@lid' },
  sendMessage: async (jid, content) => sent.push(content),
  groupMetadata: async () => ({ subject, participants: people }),
  groupUpdateSubject: async (jid, name) => { subject = name; },
  groupParticipantsUpdate: async (jid, ids, action) => actions.push([action, ...ids]),
};
const media = { render: async (op) => Buffer.from(op) };
const streaks = createStreaks({ store, log, now });
const handle = createMessageHandler({ store, log, media, streaks, now, ai: async (p) => 'AI:' + p });

async function say(who, text, extra) {
  const before = sent.length;
  time += 6000;
  await handle({ key: { remoteJid: G, participant: who === 'me' ? undefined : who, fromMe: who === 'me' },
    message: extra || { conversation: text } }, sock, async () => Buffer.from('img'));
  return sent.slice(before);
}

(async () => {
  assert.strictEqual(suggest('bear'), 'brat');
  assert.strictEqual(suggest('zzzzzz'), null);
  assert.ok((await say('a@lid', './bear'))[0].text.includes('./brat'));
  assert.ok((await say('a@lid', './menu'))[0].text.includes('./streak'));
  assert.strictEqual((await say('a@lid', './ai halo'))[0].text, 'AI:halo');
  assert.strictEqual((await say('a@lid', './brat halo dunia'))[0].sticker.toString(), 'brat');
  assert.strictEqual((await say('a@lid', '', { imageMessage: { caption: './brat' } }))[0].sticker.toString(), 'sticker');
  const reply = (quotedMessage) => ({ extendedTextMessage: { text: './toimg', contextInfo: { quotedMessage, stanzaId: '1' } } });
  assert.strictEqual((await say('a@lid', '', reply({ stickerMessage: {} })))[0].image.toString(), 'toimg');

  // proteksi: izin
  assert.ok((await say('a@lid', './antispam on'))[0].text.includes('tidak berwenang'));
  await say('adm@lid', './antispam on');
  assert.ok((await say('adm@lid', './antikudeta on'))[0].text.includes('tidak berwenang'));
  await say('creator@lid', './antikudeta on');

  for (let i = 0; i < 4; i++) assert.strictEqual((await say('a@lid', 'spam')).length, 0);
  await say('a@lid', 'spam');
  assert.deepStrictEqual(actions.pop(), ['remove', 'a@lid']);
  for (let i = 0; i < 6; i++) await say('adm@lid', 'admin spam');
  assert.strictEqual(actions.length, 0);

  const demote = (author, target) => handle.protection.onParticipants(
    { id: G, author, participants: [{ id: target }], action: 'demote' }, sock);
  await demote('creator@lid', 'adm@lid');
  await demote('bot@lid', 'adm@lid');
  assert.strictEqual(actions.length, 0);
  await demote('b@lid', 'adm@lid');
  assert.deepStrictEqual(actions.pop(), ['promote', 'adm@lid']);
  await say('creator@lid', '', { extendedTextMessage: { text: './kuxdeta @b', contextInfo: { mentionedJid: ['b@lid'] } } });
  await demote('b@lid', 'adm@lid');
  assert.strictEqual(actions.length, 0);

  // streak: grup 5 orang butuh 3 orang aktif
  assert.deepStrictEqual([required(4), required(5)], [2, 3]);
  assert.deepStrictEqual([quota(0), quota(1), quota(50), quota(51), quota(101), quota(151)], [3, 5, 5, 7, 9, 11]);
  await say('a@lid', './streak kirim');
  assert.ok((await say('a@lid', './streak terima'))[0].text.includes('orang lain'));
  await say('b@lid', './streak terima');
  assert.strictEqual(streaks.get(G).count, 0);
  await say('adm@lid', 'hai');
  assert.strictEqual(streaks.get(G).count, 1);
  assert.strictEqual(subject, 'Grup Santai 🔥1');
  assert.strictEqual((await say('a@lid', './streak photo'))[0].image.toString(), 'streak');
  time += 24 * HOUR; // jendela kedua, belum terpenuhi
  time = Date.parse('2026-01-02T13:31:00Z'); // 20:31 WIB
  let before = sent.length;
  await streaks.tick(sock);
  await streaks.tick(sock);
  assert.deepStrictEqual(sent.slice(before).map((x) => x.text), [REMINDER]);
  time += 48 * HOUR;
  await streaks.tick(sock);
  assert.strictEqual(streaks.get(G).state, 'broken');
  assert.strictEqual(subject, 'Grup Santai');
  await say('a@lid', './streak pulihkan');
  assert.deepStrictEqual([streaks.get(G).state, streaks.get(G).count, streaks.get(G).used], ['active', 1, 1]);
  assert.strictEqual(subject, 'Grup Santai 🔥1');
  assert.ok((await say('a@lid', './streak pengingat tambah 19:00'))[0].text.includes('19:00, 20:30, 21:30'));

  // chat pribadi: nama kontak
  const P = '628333@s.whatsapp.net';
  const names = [];
  sock.addOrEditContact = async (jid, c) => names.push(c.fullName);
  const dm = async (fromMe, text) => {
    time += 6000;
    await handle({ key: { remoteJid: P, fromMe }, message: { conversation: text } }, sock);
  };
  await dm(true, './streak kirim');
  await dm(false, './streak terima');
  await dm(false, './streak nama Curang');
  assert.strictEqual(names.length, 0);
  await dm(true, './streak nama Budi Santoso');
  assert.deepStrictEqual(names, ['Budi Santoso 🔥1']);

  // fitur v1.0.0
  const { calculate, duration } = require(base + '/fun');
  assert.deepStrictEqual([calculate('12*(3+4)'), calculate('1/0'), calculate('process.exit()')], [84, null, null]);
  assert.deepStrictEqual([duration('10m'), duration('x')], [600000, null]);
  assert.ok((await say('a@lid', './leaderboard'))[0].text.includes('Leaderboard'));
  assert.strictEqual((await say('a@lid', './polling Makan? | Ya | Tidak'))[0].poll.values.length, 2);
  await say('adm@lid', './antilink on');
  assert.ok((await say('a@lid', 'cek https://contoh.com'))[0].delete);
  assert.ok(!(await say('adm@lid', 'cek https://contoh.com')).some((x) => x.delete));
  await say('adm@lid', './welcome on');
  before = sent.length;
  await handle.protection.onParticipants({ id: G, author: 'adm@lid', participants: [{ id: 'c@lid' }], action: 'add' }, sock);
  assert.ok(sent[before].text.includes('@c'));
  assert.ok((await say('a@lid', './welcome set curang'))[0].text.includes('tidak berwenang'));
  await say('adm@lid', './welcome set Halo {nama}!\nSelamat di {grup}');
  before = sent.length;
  await handle.protection.onParticipants({ id: G, author: 'adm@lid', participants: [{ id: 'd@lid' }], action: 'add' }, sock);
  assert.strictEqual(sent[before].text, 'Halo @d!\nSelamat di ' + subject);
  assert.deepStrictEqual(sent[before].mentions, ['d@lid']);
  assert.ok((await say('adm@lid', './tagall rapat'))[0].mentions.length === 5);
  await say('a@lid', './ingatkan 1m minum');
  time += 61000;
  before = sent.length;
  await handle.remind(sock);
  assert.ok(sent[before].text.includes('minum'));

  await say('me', './oadmin on');
  assert.strictEqual((await say('a@lid', './ping')).length, 0);
  assert.strictEqual((await say('me', './ping'))[0].text, 'Pong 🏓');

  // AI tanpa key tidak memanggil jaringan
  assert.ok((await createAI({ getConfig: async () => ({}), fetchFn: () => assert.fail() })('x')).includes('API key'));

  // jembatan gambar dengan Android tiruan
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xgpt-'));
  const bridge = createMedia({ socketPath: path.join(dir, 'm.sock'), tmpDir: path.join(dir, 'tmp'), log });
  await new Promise((r) => bridge.server.on('listening', r));
  const android = net.connect(path.join(dir, 'm.sock'));
  android.on('data', (d) => {
    const job = JSON.parse(String(d));
    fs.writeFileSync(job.output, 'hasil ' + job.text);
    android.write(JSON.stringify({ id: job.id, ok: true }) + '\n');
  });
  await new Promise((r) => setTimeout(r, 50));
  assert.strictEqual(String(await bridge.render('brat', { text: 'hai' })), 'hasil hai');
  android.destroy();
  bridge.close();
  console.log('TES FITUR LULUS');
})().catch((e) => { console.error(e); process.exit(1); });
