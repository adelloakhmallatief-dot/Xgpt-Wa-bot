'use strict';
// Banyak nomor dalam satu aplikasi: tiap nomor punya session, koneksi, dan pengaturan sendiri.
const fs = require('fs');
const path = require('path');
const { createConnection, normalizePhone } = require('./connection');
const { botIds } = require('./wa');

const MAX = 5;
const SHARED = ['paused', 'received', 'commands']; // status dan statistik seluruh aplikasi

function scopedStore(store, phone) {
  const key = (k) => (SHARED.includes(k) ? k : `acc:${phone}:${k}`);
  return {
    get: (k, def) => store.get(key(k), def),
    set: (k, v) => store.set(key(k), v),
    incr: (k) => store.incr(key(k)),
  };
}

function createAccounts({ root, store, log, setup, connect = createConnection }) {
  const accounts = new Map();
  const socketOf = (a) => a.connection.socket();

  /** Nomor lain milik aplikasi ini yang sedang tersambung. */
  const peers = (phone) => [...accounts.entries()]
    .filter(([p, a]) => p !== phone && socketOf(a))
    .map(([p, a]) => ({ phone: p, ids: botIds(socketOf(a)) }));

  function add(phone) {
    const accountStore = scopedStore(store, phone);
    const tag = '[..' + phone.slice(-4) + '] ';
    const accountLog = { info: (m) => log.info(tag + m), error: (m) => log.error(tag + m) };
    const handlers = setup({ store: accountStore, log: accountLog, phone, peers: () => peers(phone) });
    const connection = connect({ dir: path.join(root, phone), log: accountLog, ...handlers });
    const account = { connection, store: accountStore, streaks: handlers.streaks };
    accounts.set(phone, account);
    return account;
  }

  return {
    resume() {
      fs.mkdirSync(root, { recursive: true });
      for (const phone of fs.readdirSync(root).sort()) {
        if (normalizePhone(phone) === phone) add(phone).connection.resume();
      }
    },
    pair(input) {
      const phone = normalizePhone(input);
      if (!phone) return 'Nomor tidak valid';
      const existing = accounts.get(phone);
      if (!existing && accounts.size >= MAX) return `Maksimal ${MAX} nomor. Hapus salah satu dulu.`;
      return (existing || add(phone)).connection.pair(phone);
    },
    logout(input) {
      const account = accounts.get(input);
      if (!account) return 'Nomor tidak ditemukan';
      account.connection.logout();
      accounts.delete(input);
      return null;
    },
    list: () => [...accounts.entries()].map(([phone, a]) => ({ phone, ...a.connection.status() })),
    groups() {
      const all = new Set();
      for (const a of accounts.values()) {
        a.store.get('protected', []).forEach((j) => all.add(j));
        Object.keys(a.store.get('streaks', {})).filter((j) => j.endsWith('@g.us')).forEach((j) => all.add(j));
      }
      return all.size;
    },
    async tick() {
      for (const a of accounts.values()) {
        const sock = socketOf(a);
        if (sock) await a.streaks.tick(sock).catch((e) => log.error('Streak: ' + e.message));
      }
    },
  };
}
module.exports = { createAccounts, scopedStore, MAX };
