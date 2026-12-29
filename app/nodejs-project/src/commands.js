'use strict';
const { unwrap, textOf, contextOf, bare, idsOf, overlaps, find, createGroups } = require('./wa');
const { createProtection } = require('./protection');
const { calculate, options, duration } = require('./fun');
const { createExtras } = require('./extras');
const { splitFrames, sticker } = require('./anim');

const HELP = {
  menu: './menu : daftar command', help: './help <command> : cara pakai', ping: './ping : cek bot hidup', info: './info : info bot',
  ai: './ai <pesan> : tanya AI (ingat obrolan 30 menit). ./ai reset : lupakan',
  brat: './brat <kata> : stiker teks. Dengan foto, video, atau GIF (kirim/balas) : jadi stiker',
  qbrat: './qbrat <kata> : stiker bergerak, kata muncul satu per satu',
  toimg: './toimg : balas stiker untuk jadi gambar',
  streak: './streak [kirim|terima|pulihkan|pengingat|photo|nama]', leaderboard: './leaderboard : paling rajin jaga streak',
  antispam: './antispam on|off', antilink: './antilink on|off', antikudeta: './antikudeta on|off',
  kuxdeta: './kuxdeta @admin | hapus @admin', warn: './warn @anggota (3x = dikeluarkan) | reset @anggota',
  welcome: './welcome on|off|reset, atau ./welcome set <pesan> (pakai {nama} dan {grup})',
  goodbye: './goodbye on|off|reset, atau ./goodbye set <pesan> (pakai {nama} dan {grup})',
  tutup: './tutup | ./tutup 22:00 | ./tutup off', buka: './buka | ./buka 06:00 | ./buka off',
  tagall: './tagall <pesan>', rangkum: './rangkum on|off, lalu ./rangkum',
  autoreply: './autoreply tambah halo | Hai! , hapus halo, daftar',
  tebakkata: './tebakkata : susun huruf', kuis: './kuis : pertanyaan acak', nyerah: './nyerah : lihat jawaban',
  skor: './skor : peringkat game', tod: './tod truth|dare', dadu: './dadu : lempar dadu',
  afk: './afk <alasan>', polling: './polling Tanya | A | B', pilih: './pilih A | B | C',
  hitung: './hitung 12*(3+4)', ingatkan: './ingatkan 10m minum air (m menit, j jam, h hari)',
  oadmin: './oadmin on|off (khusus pemilik)',
};
const SECTIONS = {
  '✨ UMUM': ['menu', 'help', 'ping', 'info'],
  '🎨 AI & STIKER': ['ai', 'brat', 'qbrat', 'toimg'],
  '🔥 STREAK': ['streak', 'leaderboard'],
  '🛡️ PENJAGA GRUP': ['antispam', 'antilink', 'antikudeta', 'kuxdeta', 'warn'],
  '👥 KELOLA GRUP': ['welcome', 'goodbye', 'tutup', 'buka', 'tagall', 'rangkum', 'autoreply'],
  '🎮 GAME': ['tebakkata', 'kuis', 'nyerah', 'skor', 'tod', 'dadu'],
  '🧰 ALAT': ['afk', 'polling', 'pilih', 'hitung', 'ingatkan'],
  '🔒 PEMILIK': ['oadmin'],
};
const MENU = '╭─「 🤖 *Brankly WhatsApp* 」\n│ Halo! Ini yang bisa aku bantu.\n╰────────────\n'
  + Object.entries(SECTIONS).map(([title, names]) =>
    `\n╭─ *${title}*\n` + names.map((n) => `│ ./${n}`).join('\n') + '\n╰────').join('')
  + '\n\n💡 Cara pakai: ./help <command>';

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}
function suggest(name) {
  if (name.length < 3) return null;
  const [best] = Object.keys(HELP).map((k) => [k, distance(name, k)]).sort((a, b) => a[1] - b[1]);
  return best[1] <= 2 ? best[0] : null;
}

function createMessageHandler({ store, log, media, ai, streaks, protection, groups, phone = '', peers = () => [], now = Date.now }) {
  groups = groups || createGroups(now);
  protection = protection || createProtection({ store, log, groups, peers, now });
  const cooldown = new Map();
  const started = now();
  const extras = createExtras({ store, log, ai, groups, now });
  const memory = new Map(); // obrolan AI, hanya di RAM

  async function onMessage(msg, sock, download) {
    const jid = msg.key?.remoteJid;
    if (!msg.message || !jid || jid === 'status@broadcast') return;
    const owner = msg.key.fromMe === true; // pemilik = akun WhatsApp yang ditautkan
    const isGroup = jid.endsWith('@g.us');
    const sender = owner ? 'me' : bare(msg.key.participant || jid);
    const paused = store.get('paused', false);
    if (!owner) store.incr('received');
    if (!paused && (await protection.checkSpam(msg, sock) || await protection.checkLink(msg, sock))) return;

    const m = unwrap(msg.message);
    const text = textOf(m);
    if (streaks?.get(jid)) {
      const size = isGroup ? (await groups.get(sock, jid)).participants.length : 2;
      streaks.record(jid, sender, size);
      await streaks.syncName(jid, sock);
    }
    const match = /^\.\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(text);
    if (paused) return;
    if (!match) {
      // Pesan dari nomor lain milik aplikasi ini diabaikan supaya tidak saling membalas.
      if (!owner && peers().some((p) => overlaps(p.ids, [sender]))) return;
      const say = (content) => sock.sendMessage(jid, content, { quoted: msg });
      return extras.onText({ msg, sock, jid, sender, owner, text, context: contextOf(m),
        send: say, reply: (t) => say({ text: t }) });
    }
    const name = match[1].toLowerCase();
    const rest = (match[2] || '').trim();
    const args = rest.toLowerCase().split(/\s+/).filter(Boolean);
    if (!owner && (name === 'oadmin' || store.get('ownerOnly', false))) return;
    if (!owner && peers().length) {
      const others = peers();
      const from = [sender, bare(msg.key.participantAlt)].filter(Boolean);
      // Command dari nomor lain milik aplikasi ini ditangani oleh nomor itu sendiri.
      if (others.some((p) => overlaps(p.ids, from))) return;
      // Di grup yang berisi beberapa nomor kita, cukup satu yang membalas.
      if (isGroup) {
        const meta = await groups.get(sock, jid);
        if (others.some((p) => p.phone < phone && find(meta, p.ids))) return;
      }
    }

    const send = (content) => sock.sendMessage(jid, content, { quoted: msg });
    const reply = (t) => send({ text: t });
    if (!Object.hasOwn(HELP, name)) {
      const guess = suggest(name);
      if (guess) await reply(`🤔 Mungkin yang anda maksud *./${guess}*?`);
      return;
    }
    if (!owner && ['ai', 'brat', 'qbrat', 'toimg', 'streak', 'polling', 'pilih', 'dadu', 'hitung', 'ingatkan', 'leaderboard', 'tebakkata', 'kuis', 'tod', 'rangkum'].includes(name)) {
      if (now() - (cooldown.get(sender) || 0) < 5000) return;
      if (cooldown.size > 500) cooldown.clear();
      cooldown.set(sender, now());
    }
    store.incr('commands');
    log.info('Command ./' + name);

    const context = contextOf(m);
    const quoted = context.quotedMessage ? unwrap(context.quotedMessage) : null;
    const fetchMedia = async (content, media) => {
      if (Number(media.fileLength || 0) > 10 * 1024 * 1024) throw new Error('File terlalu besar');
      const key = content === m ? msg.key : { remoteJid: jid, id: context.stanzaId, participant: context.participant };
      return download({ key, message: content });
    };
    const moderator = async (creatorOnly) => {
      if (owner) return true;
      const meta = await groups.get(sock, jid);
      const role = find(meta, [sender, bare(msg.key.participantAlt)].filter(Boolean))?.admin;
      return creatorOnly ? role === 'superadmin' : Boolean(role);
    };

    try {
      if (Object.hasOwn(extras.commands, name)) {
        return await extras.commands[name]({ msg, sock, jid, isGroup, owner, sender, rest, args, context,
          send, reply, moderator, protection });
      }
      switch (name) {
        case 'menu': return await reply(MENU);
        case 'help': return await reply(HELP[args[0]?.replace('./', '')] || MENU);
        case 'ping': return await reply('Pong 🏓');
        case 'info': {
          const minutes = Math.floor((now() - started) / 60000);
          return await reply(`🤖 Brankly WhatsApp\nAktif: ${Math.floor(minutes / 60)} jam ${minutes % 60} menit\n`
            + `Command dijalankan: ${store.get('commands', 0)}\nMode pemilik: ${store.get('ownerOnly', false) ? 'aktif' : 'mati'}`);
        }
        case 'oadmin': {
          if (args[0] && !['on', 'off'].includes(args[0])) return await reply('Pakai: ./oadmin on atau ./oadmin off');
          const on = args[0] ? args[0] === 'on' : !store.get('ownerOnly', false);
          store.set('ownerOnly', on);
          return await reply(on ? '🔒 Mode pemilik aktif. Hanya pemilik yang bisa memakai command.'
            : '🔓 Mode pemilik mati. Semua orang bisa memakai command.');
        }
        case 'ai': {
          const id = jid + '|' + sender;
          if (args[0] === 'reset' && args.length === 1) {
            memory.delete(id);
            return await reply('🧠 Oke, obrolan kita sudah aku lupakan.');
          }
          const prompt = rest || (quoted ? textOf(quoted) : '');
          if (!prompt) return await reply(HELP.ai);
          const old = memory.get(id);
          const history = old && now() - old.at < 30 * 60000 ? old.history : [];
          const answer = await ai(prompt, history);
          if (memory.size > 200) memory.clear();
          memory.set(id, { at: now(), history: [...history,
            { role: 'user', content: prompt.slice(0, 2000) }, { role: 'assistant', content: answer.slice(0, 2000) }].slice(-6) });
          return await reply(answer);
        }
        case 'brat': {
          const source = [m, quoted].find((x) => x?.imageMessage);
          if (source) {
            if (source.imageMessage.viewOnce) return await reply('Foto sekali lihat tidak bisa dijadikan stiker.');
            const input = await fetchMedia(source, source.imageMessage);
            return await send({ sticker: await media.render('sticker', { input }) });
          }
          const words = rest || (quoted ? textOf(quoted) : '');
          const clip = [m, quoted].find((x) => x?.videoMessage);
          if (clip && !rest) {
            if (clip.videoMessage.viewOnce) return await reply('Video sekali lihat tidak bisa dijadikan stiker.');
            const input = await fetchMedia(clip, clip.videoMessage);
            const frames = splitFrames(await media.render('video', { input }));
            return await send({ sticker: sticker(frames, frames.map(() => 250)), isAnimated: true });
          }
          if (!words) return await reply(HELP.brat);
          return await send({ sticker: await media.render('brat', { text: words.slice(0, 200) }) });
        }
        case 'qbrat': {
          const words = (rest || (quoted ? textOf(quoted) : '')).split(/\s+/).filter(Boolean).slice(0, 15);
          if (!words.length) return await reply(HELP.qbrat);
          const frames = splitFrames(await media.render('qbrat', { text: words.join(' ').slice(0, 200) }));
          const times = frames.map((_, i) => (i === frames.length - 1 ? 2000 : 450));
          return await send({ sticker: sticker(frames, times), isAnimated: true });
        }
        case 'toimg': {
          if (!quoted?.stickerMessage) return await reply(HELP.toimg);
          const input = await fetchMedia(quoted, quoted.stickerMessage);
          return await send({ image: await media.render('toimg', { input }) });
        }
        case 'antispam':
        case 'antikudeta':
        case 'antilink':
        case 'welcome': {
          if (!isGroup) return await reply('Command ini khusus grup.');
          if (!await moderator(name === 'antikudeta')) return await reply('⛔ Kamu tidak berwenang.');
          const cfg = protection.config(jid);
          if (name === 'welcome' && args[0] === 'set') {
            const custom = rest.slice(3).trim(); // huruf besar dan baris baru dipertahankan
            if (!custom) return await reply(HELP.welcome);
            Object.assign(cfg, { welcome: true, welcomeText: custom.slice(0, 1000) });
            protection.save(jid, cfg);
            return await reply('✅ Pesan sambutan disimpan dan welcome aktif.');
          }
          if (name === 'welcome' && args[0] === 'reset') {
            delete cfg.welcomeText;
            protection.save(jid, cfg);
            return await reply('✅ Pesan sambutan kembali ke bawaan.');
          }
          if (!['on', 'off'].includes(args[0])) return await reply(`${name}: ${cfg[name] ? 'aktif' : 'mati'}\n${HELP[name]}`);
          cfg[name] = args[0] === 'on';
          protection.save(jid, cfg);
          return await reply(`✅ ${name} ${cfg[name] ? 'aktif. Jadikan bot admin agar bisa bertindak.' : 'mati.'}`);
        }
        case 'kuxdeta': {
          if (!isGroup) return await reply('Command ini khusus grup.');
          if (!await moderator(true)) return await reply('Hanya pemilik bot atau pembuat grup.');
          const mentioned = context.mentionedJid || [];
          if (!mentioned.length) return await reply(HELP.kuxdeta);
          const meta = await groups.get(sock, jid);
          const ids = mentioned.flatMap((x) => [bare(x), ...idsOf(find(meta, [bare(x)]))]);
          const cfg = protection.config(jid);
          cfg.trusted = cfg.trusted.filter((x) => !ids.includes(x));
          if (args[0] !== 'hapus') cfg.trusted.push(...new Set(ids));
          protection.save(jid, cfg);
          return await reply(args[0] === 'hapus' ? '✅ Admin tepercaya dihapus.' : '✅ Admin tepercaya ditambahkan.');
        }
        case 'tagall': {
          if (!isGroup) return await reply('Command ini khusus grup.');
          if (!await moderator(false)) return await reply('⛔ Kamu tidak berwenang.');
          if (now() - (cooldown.get('tag' + jid) || 0) < 60000) return await reply('Tunggu sebentar sebelum tagall lagi.');
          cooldown.set('tag' + jid, now());
          const ids = (await groups.get(sock, jid)).participants.slice(0, 256).map((p) => p.id);
          return await send({ text: `📢 ${rest || 'Halo semua!'}\n\n` + ids.map((i) => '@' + i.split('@')[0]).join(' '), mentions: ids });
        }
        case 'leaderboard': {
          const score = Object.entries(streaks.get(jid)?.score || {}).sort((a, b) => b[1] - a[1]).slice(0, 10);
          if (!score.length) return await reply('Belum ada data. Mulai dengan ./streak kirim');
          const me = bare(sock.user?.id);
          const ids = score.map(([id]) => (id === 'me' ? me : id));
          return await send({ text: '🏆 *Leaderboard Streak*\n' + score.map(([, n], i) =>
            `${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} @${ids[i].split('@')[0]} : ${n} hari`).join('\n'), mentions: ids });
        }
        case 'polling': {
          const [question, ...values] = options(rest);
          const unique = [...new Set(values)].slice(0, 12);
          if (unique.length < 2) return await reply(HELP.polling);
          return await sock.sendMessage(jid, { poll: { name: question.slice(0, 200), values: unique, selectableCount: 1 } });
        }
        case 'pilih': {
          const list = options(rest);
          return await reply(list.length < 2 ? HELP.pilih : '🎯 Aku pilih: ' + list[Math.floor(Math.random() * list.length)]);
        }
        case 'dadu': {
          const value = 1 + Math.floor(Math.random() * 6);
          return await send({ sticker: await media.render('dadu', { count: value }) });
        }
        case 'hitung': {
          const value = calculate(rest);
          return await reply(value === null ? HELP.hitung : '🧮 ' + value);
        }
        case 'ingatkan': {
          const [time, ...words] = rest.split(/\s+/);
          const wait = duration(time);
          if (!wait || !words.length) return await reply(HELP.ingatkan);
          const list = store.get('timers', []);
          if (list.filter((t) => t.sender === sender).length >= 5) return await reply('Maksimal 5 pengingat aktif.');
          list.push({ jid, sender, at: now() + wait, text: words.join(' ').slice(0, 500) });
          store.set('timers', list);
          return await reply('⏰ Oke, nanti diingatkan.');
        }
        case 'streak': {
          if (args[0] === 'nama') {
            if (isGroup) return await reply('Di grup, nama grup diubah otomatis.');
            if (!owner) return await reply('Hanya pemilik bot yang bisa mengatur nama kontak.');
            const contact = jid.endsWith('@lid') ? msg.key.remoteJidAlt : jid;
            await reply(streaks.setName(jid, rest.slice(4).trim(), contact ? bare(contact) : jid));
            return await streaks.syncName(jid, sock);
          }
          if (args[0] === 'photo') {
            const s = streaks.get(jid);
            if (s?.state !== 'active') return await reply('Belum ada streak aktif.');
            return await send({ image: await media.render('streak', { count: s.count }), caption: `🔥 ${s.count}` });
          }
          const size = isGroup ? (await groups.get(sock, jid)).participants.length : 2;
          await reply(streaks.command(jid, sender, args, size));
          return await streaks.syncName(jid, sock);
        }
      }
    } catch (e) {
      log.error(`./${name}: ${e.message}`);
      await reply('😵 Ups, gagal: ' + e.message);
    }
  }
  /** Dipanggil tiap menit. */
  onMessage.remind = async (sock) => {
    const list = store.get('timers', []);
    const due = list.filter((t) => t.at <= now());
    if (!due.length) return;
    store.set('timers', list.filter((t) => t.at > now()));
    for (const t of due) await sock.sendMessage(t.jid, { text: '⏰ Pengingat: ' + t.text });
  };
  onMessage.extras = extras;
  onMessage.protection = protection;
  return onMessage;
}
module.exports = { createMessageHandler, suggest, MENU };
