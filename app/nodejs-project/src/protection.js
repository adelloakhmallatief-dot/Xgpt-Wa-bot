'use strict';
const { unwrap, textOf, contextOf, bare, idsOf, overlaps, find, botIds } = require('./wa');

const WINDOW = 30000;
const LIMIT = 5;

function createProtection({ store, log, groups, peers = () => [], now = Date.now }) {
  const ours = () => peers().flatMap((p) => p.ids);
  const recent = new Map();
  const recoveries = new Map();
  const warned = new Map();
  const config = (jid) => store.get('group:' + jid, { antispam: false, antikudeta: false, antilink: false, welcome: false, goodbye: false, trusted: [] });
  const save = (jid, cfg) => {
    store.set('group:' + jid, cfg);
    const list = store.get('protected', []).filter((x) => x !== jid);
    if (cfg.antispam || cfg.antikudeta || cfg.antilink || cfg.welcome || cfg.goodbye) list.push(jid);
    store.set('protected', list);
  };

  function signature(message) {
    const m = unwrap(message);
    if (m.stickerMessage) return 's:' + Buffer.from(m.stickerMessage.fileSha256 || []).toString('base64');
    const text = textOf(m).toLowerCase().replace(/\s+/g, ' ');
    return text ? 't:' + text : null;
  }

  const LINK = /(https?:\/\/|www\.|chat\.whatsapp\.com\/|wa\.me\/|t\.me\/)\S+/i;

  /** true bila pesan berisi link dari bukan admin dan antilink aktif. */
  async function checkLink(msg, sock) {
    const jid = msg.key.remoteJid;
    const sender = msg.key.participant;
    if (msg.key.fromMe || !jid.endsWith('@g.us') || !sender || !config(jid).antilink) return false;
    if (!LINK.test(textOf(unwrap(msg.message)))) return false;
    const meta = await groups.get(sock, jid);
    const who = [sender, msg.key.participantAlt].filter(Boolean).map(bare);
    if (find(meta, who)?.admin || overlaps(who, ours())) return false;
    if (!find(meta, botIds(sock))?.admin) return false;
    await sock.sendMessage(jid, { delete: msg.key });
    await sock.sendMessage(jid, { text: '🔗 Link dihapus. Hanya admin yang boleh kirim link.' });
    log.info('Antilink: 1 pesan dihapus');
    return true;
  }

  /** true bila pesan ditangani sebagai spam. */
  async function checkSpam(msg, sock) {
    const jid = msg.key.remoteJid;
    const sender = msg.key.participant;
    if (msg.key.fromMe || !jid.endsWith('@g.us') || !sender || !config(jid).antispam) return false;
    const sig = signature(msg.message);
    if (!sig) return false;
    const t = now();
    if (recent.size > 500) recent.clear();
    const id = jid + '|' + sender;
    const list = (recent.get(id) || []).filter((x) => t - x.t < WINDOW);
    list.push({ t, sig, key: msg.key });
    recent.set(id, list.slice(-30));
    const same = list.filter((x) => x.sig === sig);
    if (same.length < LIMIT) return false;

    const meta = await groups.get(sock, jid);
    const who = [sender, msg.key.participantAlt].filter(Boolean).map(bare);
    if (find(meta, who)?.admin || overlaps(who, ours())) return false;
    recent.set(id, list.filter((x) => x.sig !== sig));
    if (!find(meta, botIds(sock))?.admin) {
      if (t - (warned.get(jid) || 0) > 600000) {
        warned.set(jid, t);
        await sock.sendMessage(jid, { text: '⚠️ Spam terdeteksi. Jadikan bot admin agar bisa bertindak.' });
      }
      return true;
    }
    for (const x of same) await sock.sendMessage(jid, { delete: x.key }).catch(() => {});
    await sock.groupParticipantsUpdate(jid, [sender], 'remove');
    await sock.sendMessage(jid, { text: '🚫 Spam terdeteksi, pelaku dikeluarkan.' });
    log.info('Antispam: 1 anggota dikeluarkan');
    return true;
  }

  async function onParticipants(event, sock) {
    const jid = event.id;
    groups.drop(jid);
    const cfg = config(jid);
    const greet = event.action === 'add' ? cfg.welcome && ['welcomeText', '👋 Selamat datang {nama} di *{grup}*! Semoga betah ya.']
      : event.action === 'remove' && cfg.goodbye && ['goodbyeText', '👋 Sampai jumpa {nama}. Hati-hati di jalan!'];
    if (greet) {
      const who = event.participants.map((x) => (typeof x === 'string' ? x : x.id));
      const names = who.map((x) => '@' + x.split('@')[0]).join(' ');
      const { subject } = await groups.get(sock, jid);
      const custom = cfg[greet[0]];
      let text = (custom || greet[1]).replace(/\{nama\}/gi, () => names).replace(/\{grup\}/gi, () => subject);
      if (custom && !/\{nama\}/i.test(custom)) text = `${names}\n${text}`; // anggotanya tetap di-tag
      await sock.sendMessage(jid, { text, mentions: who });
    }
    if (!cfg.antikudeta || event.action !== 'demote') return;
    const meta = await groups.get(sock, jid);
    let actor = [event.author, event.authorPn].filter(Boolean).map(bare);
    const actorInfo = find(meta, actor);
    if (actorInfo) actor = actor.concat(idsOf(actorInfo));
    const me = botIds(sock);
    if (overlaps(actor, ours())) return;
    if (!actor.length || overlaps(actor, me) || actorInfo?.admin === 'superadmin'
      || overlaps(actor, cfg.trusted)) return;

    const targets = event.participants.map((p) => ({ ids: idsOf(p), jid: typeof p === 'string' ? p : p.id }))
      .filter((p) => !overlaps(p.ids, actor));
    if (!targets.length) return;
    const canRestore = Boolean(find(meta, me)?.admin);
    const restore = targets.filter((p) => {
      const key = jid + '|' + p.jid;
      const times = (recoveries.get(key) || []).filter((t) => now() - t < 600000);
      if (!canRestore || times.length >= 3) return false;
      recoveries.set(key, times.concat(now()));
      return true;
    }).map((p) => p.jid);

    let done = false;
    if (restore.length) {
      done = await sock.groupParticipantsUpdate(jid, restore, 'promote').then(() => true, () => false);
    }
    await sock.sendMessage(jid, {
      text: '🛡️ *Antikudeta*: ada penurunan admin tanpa izin. '
        + (done ? 'Jabatan sudah dipulihkan.' : 'Bot tidak bisa memulihkan, cek daftar admin.'),
    });
    log.info('Antikudeta: demosi terdeteksi');
  }

  return { config, save, checkLink, checkSpam, onParticipants };
}
module.exports = { createProtection };
