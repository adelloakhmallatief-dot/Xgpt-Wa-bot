'use strict';
const DAY = 24 * 60 * 60 * 1000;
const DEFAULT_TIMES = ['20:30', '21:30'];
const REMINDER = 'Jangan biarkan streak kalian mati🔥';

/** Jatah pemulihan berdasarkan rekor streak tanpa pemulihan. */
const quota = (best) => (best < 1 ? 3 : 5 + 2 * Math.floor((best - 1) / 50));
const required = (groupSize) => (groupSize >= 5 ? 3 : 2);

function createStreaks({ store, log, now = Date.now }) {
  const all = () => store.get('streaks', {});
  const put = (jid, s) => { const map = all(); map[jid] = s; store.set('streaks', map); };

  function roll(s) {
    while (s.state === 'active' && now() - s.start >= DAY) {
      if (s.met) { s.start += DAY; s.active = []; s.met = false; }
      else { s.state = 'broken'; s.last = s.count; s.count = 0; s.clean = 0; s.justBroke = true; }
    }
    return s;
  }
  function touch(s, sender) {
    if (s.state !== 'active') return;
    if (!s.active.includes(sender)) {
      s.active.push(sender);
      s.score = s.score || {};
      s.score[sender] = (s.score[sender] || 0) + 1; // hari aktif, untuk leaderboard
    }
    if (!s.met && s.active.length >= s.need) {
      s.met = true; s.count++; s.clean++;
      s.best = Math.max(s.best, s.clean);
    }
  }
  function get(jid) {
    const s = all()[jid];
    if (!s) return null;
    roll(s);
    put(jid, s);
    return s;
  }
  function record(jid, sender, groupSize) {
    const s = get(jid);
    if (!s || s.state !== 'active') return;
    s.need = jid.endsWith('@g.us') ? required(groupSize) : 2;
    touch(s, sender);
    put(jid, s);
  }

  const describe = (s) => {
    if (!s) return 'Belum ada streak. Ketik ./streak kirim';
    if (s.state === 'invited') return 'Menunggu diterima: ./streak terima';
    const left = Math.max(0, quota(s.best) - s.used);
    if (s.state === 'broken') return `💔 Streak putus di ${s.last}. Sisa pemulihan: ${left}. ./streak pulihkan`;
    return `🔥 ${s.count} hari\nAktif hari ini: ${s.active.length}/${s.need}${s.met ? ' ✅' : ''}\nSisa pemulihan: ${left}`;
  };

  function command(jid, sender, args, groupSize) {
    const [action, sub, value] = args;
    let s = get(jid);
    const need = jid.endsWith('@g.us') ? required(groupSize) : 2;
    if (!action) return describe(s);
    if (action === 'kirim') {
      if (s?.state === 'active') return describe(s);
      s = { state: 'invited', inviter: sender, count: 0, last: 0, clean: 0,
        best: s?.best || 0, used: s?.used || 0, times: s?.times || [...DEFAULT_TIMES], sent: {} };
      put(jid, s);
      return '🔥 Undangan streak dikirim. Balas dengan ./streak terima';
    }
    if (action === 'terima') {
      if (s?.state !== 'invited') return 'Tidak ada undangan streak.';
      if (s.inviter === sender) return 'Undangan harus diterima orang lain.';
      Object.assign(s, { state: 'active', start: now(), active: [], met: false, need });
      touch(s, s.inviter);
      touch(s, sender);
      put(jid, s);
      return 'Streak dimulai!\n' + describe(s);
    }
    if (!s) return describe(s);
    if (action === 'pulihkan') {
      if (s.state !== 'broken') return 'Streak tidak sedang putus.';
      if (s.used >= quota(s.best)) return 'Jatah pemulihan habis.';
      Object.assign(s, { state: 'active', count: s.last, used: s.used + 1, clean: 0,
        start: now(), active: [], met: false, need });
      put(jid, s);
      return 'Streak dipulihkan.\n' + describe(s);
    }
    if (action === 'pengingat') {
      const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '') ? value : null;
      if (sub === 'reset') s.times = [...DEFAULT_TIMES];
      else if (sub === 'tambah' && time) s.times = [...new Set([...s.times, time])].sort().slice(0, 6);
      else if (sub === 'hapus' && time) s.times = s.times.filter((t) => t !== time);
      else if (sub) return 'Pakai: ./streak pengingat tambah 19:00 | hapus 19:00 | reset';
      put(jid, s);
      return '⏰ Pengingat (WIB): ' + (s.times.join(', ') || 'tidak ada');
    }
    return 'Pakai: ./streak [kirim|terima|pulihkan|pengingat|photo]';
  }

  /** Chat pribadi: nama kontak dasar yang boleh diubah bot. */
  function setName(jid, name, contact) {
    const s = get(jid);
    if (!s) return 'Mulai streak dulu: ./streak kirim';
    const clean = name.replace(/\s*🔥\s*\d*$/u, '').trim().slice(0, 60);
    if (!clean) return 'Pakai: ./streak nama Budi';
    Object.assign(s, { name: clean, contact, shown: -1 });
    put(jid, s);
    return `✅ Nama kontak akan jadi "${clean} 🔥angka".`;
  }

  /** Tampilkan "🔥N" di nama grup atau kontak; bila tidak bisa, kirim lewat pesan. */
  async function syncName(jid, sock) {
    const s = get(jid);
    if (!s) return;
    const target = s.state === 'active' ? s.count : 0;
    if ((s.shown || 0) === target) return;
    s.shown = target; // dicatat dulu agar tidak diulang terus
    put(jid, s);
    const tag = target ? ` 🔥${target}` : '';
    const message = () => target && sock.sendMessage(jid, { text: `🔥 Streak ${target} hari` });
    try {
      if (jid.endsWith('@g.us')) {
        const { subject } = await sock.groupMetadata(jid);
        const base = subject.replace(/\s*🔥\s*\d+$/u, '');
        // Nama grup maksimal 100 karakter.
        await sock.groupUpdateSubject(jid, Array.from(base).slice(0, 90).join('') + tag);
      } else if (s.name) {
        const fullName = s.name + tag;
        await sock.addOrEditContact(s.contact || jid,
          { fullName, firstName: fullName, saveOnPrimaryAddressbook: true });
      } else {
        await message();
      }
    } catch (e) {
      log.error('Nama streak: ' + e.message);
      await message();
    }
  }

  /** Dipanggil tiap menit: kabar putus, nama grup, dan pengingat. */
  async function tick(sock) {
    for (const jid of Object.keys(all())) {
      await syncName(jid, sock);
      const s = get(jid);
      if (s.justBroke) {
        delete s.justBroke;
        put(jid, s);
        await sock.sendMessage(jid, { text: describe(s) });
      }
      if (s.state !== 'active' || s.met) continue;
      const wib = new Date(now() + 7 * 3600000).toISOString();
      const date = wib.slice(0, 10);
      const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
      const current = minutes(wib.slice(11, 16));
      const due = s.times.filter((t) => current >= minutes(t) && current - minutes(t) < 30 && s.sent[t] !== date);
      if (!due.length) continue;
      due.forEach((t) => { s.sent[t] = date; });
      put(jid, s);
      await sock.sendMessage(jid, { text: REMINDER });
      log.info('Pengingat streak dikirim');
    }
  }

  return { get, record, command, setName, syncName, tick, active: () => Object.keys(all()) };
}
module.exports = { createStreaks, quota, required, REMINDER };
