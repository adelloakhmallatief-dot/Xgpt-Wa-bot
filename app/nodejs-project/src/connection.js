'use strict';
const fs = require('fs');

const loadBaileys = async () => ({ baileys: await import('baileys'), pino: require('pino') });

/** 0812... / +62 812-... -> 62812...; null bila tidak masuk akal. */
function normalizePhone(input) {
  let n = String(input || '').replace(/\D/g, '');
  if (n.startsWith('0')) n = '62' + n.slice(1);
  return n.length >= 8 && n.length <= 15 ? n : null;
}

function createConnection({ dir, log, onMessage, onParticipants, load = loadBaileys, delay = setTimeout }) {
  let sock = null;
  let generation = 0; // event dari socket lama diabaikan
  let state = 'Belum tersambung';
  let code = '';
  let retries = 0;

  const wipe = () => fs.rmSync(dir, { recursive: true, force: true });
  const stop = () => {
    generation++;
    if (sock) { try { sock.end(undefined); } catch {} sock = null; }
  };

  async function open(phone) {
    stop();
    const mine = generation;
    state = 'Menghubungkan...';
    const { baileys, pino } = await load();
    const auth = await baileys.useMultiFileAuthState(dir);
    if (mine !== generation) return;
    const logger = pino({ level: 'silent' }); // log Baileys bisa memuat data sensitif
    const s = baileys.default({
      auth: {
        creds: auth.state.creds,
        keys: baileys.makeCacheableSignalKeyStore(auth.state.keys, logger),
      },
      logger,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    sock = s;
    let asked = false;
    s.ev.on('creds.update', () => { if (mine === generation) auth.saveCreds(); });
    s.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (mine !== generation) return;
      if (qr && phone && !asked && !auth.state.creds.registered) {
        asked = true;
        try {
          const c = await s.requestPairingCode(phone);
          if (mine !== generation) return;
          code = c.slice(0, 4) + '-' + c.slice(4);
          state = 'Menunggu kode dimasukkan di WhatsApp';
          log.info('Kode pairing dibuat');
        } catch (e) {
          if (mine !== generation) return;
          stop();
          state = 'Gagal meminta kode, coba lagi nanti';
          log.error('Pairing: ' + e.message);
        }
      }
      if (connection === 'open') {
        state = 'Tersambung';
        code = '';
        retries = 0;
        log.info('WhatsApp tersambung');
      }
      if (connection !== 'close') return;
      const status = lastDisconnect?.error?.output?.statusCode;
      const reasons = baileys.DisconnectReason;
      code = '';
      if (status === reasons.loggedOut) {
        stop(); wipe();
        state = 'Perangkat dikeluarkan, lakukan pairing lagi';
      } else if (status === reasons.connectionReplaced) {
        stop();
        state = 'Sesi dibuka di tempat lain';
      } else if (status !== reasons.restartRequired && !auth.state.creds.registered) {
        stop();
        state = 'Pairing gagal atau kedaluwarsa, coba lagi';
      } else {
        const wait = status === reasons.restartRequired ? 0 : Math.min(60000, 2000 * 2 ** retries++);
        state = 'Terputus, menyambung ulang...';
        const next = generation;
        delay(() => { if (next === generation) run(); }, wait);
      }
      log.info('WhatsApp: ' + state + (status ? ` (${status})` : ''));
    });
    const download = (m) => baileys.downloadMediaMessage(m, 'buffer', {},
      { logger, reuploadRequest: s.updateMediaMessage });
    s.ev.on('group-participants.update', (event) => {
      if (mine !== generation || !onParticipants) return;
      Promise.resolve(onParticipants(event, s)).catch((e) => log.error('Grup: ' + e.message));
    });
    s.ev.on('messages.upsert', ({ messages, type }) => {
      if (mine !== generation || type !== 'notify') return;
      for (const m of messages) {
        Promise.resolve(onMessage(m, s, download)).catch((e) => log.error('Pesan: ' + e.message));
      }
    });
  }

  function run(phone) {
    return open(phone).catch((e) => {
      state = 'Gagal tersambung';
      log.error('Koneksi: ' + e.message);
    });
  }

  const registered = () => {
    try { return JSON.parse(fs.readFileSync(dir + '/creds.json', 'utf8')).registered === true; }
    catch { return false; }
  };

  return {
    resume: () => (registered() ? run() : undefined),
    pair(input) {
      const phone = normalizePhone(input);
      if (!phone) return 'Nomor tidak valid';
      if (registered()) return 'Sudah tertaut. Hapus session dulu.';
      stop(); wipe(); code = ''; retries = 0;
      run(phone);
      return null;
    },
    logout() {
      const s = sock;
      generation++; sock = null;
      if (s) Promise.resolve().then(() => s.logout()).catch(() => {});
      wipe();
      code = '';
      state = 'Belum tersambung';
      log.info('Session dihapus');
    },
    status: () => ({ whatsapp: state, pairingCode: code }),
    socket: () => (state === 'Tersambung' ? sock : null),
  };
}
module.exports = { createConnection, normalizePhone };
