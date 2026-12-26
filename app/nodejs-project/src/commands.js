'use strict';

function createMessageHandler({ store, log }) {
  return async function onMessage(m, sock) {
    const jid = m.key?.remoteJid;
    if (!m.message || !jid || jid === 'status@broadcast') return;
    const owner = m.key.fromMe === true; // pemilik = akun WhatsApp yang ditautkan
    if (!owner) store.incr('received');
    const text = (m.message.conversation || m.message.extendedTextMessage?.text || '').trim();
    const [command, arg] = text.toLowerCase().split(/\s+/);
    if (store.get('paused', false) || !['./ping', './oadmin'].includes(command)) return;
    if (!owner && (command === './oadmin' || store.get('ownerOnly', false))) return;

    let reply = 'Pong 🏓';
    if (command === './oadmin') {
      if (arg && arg !== 'on' && arg !== 'off') {
        reply = 'Pakai: ./oadmin, ./oadmin on, atau ./oadmin off';
      } else {
        const on = arg ? arg === 'on' : !store.get('ownerOnly', false);
        store.set('ownerOnly', on);
        reply = on ? '🔒 Mode pemilik aktif. Hanya pemilik yang bisa memakai command.'
          : '🔓 Mode pemilik mati. Semua orang bisa memakai command.';
      }
    }
    store.incr('commands');
    log.info('Command ' + command);
    await sock.sendMessage(jid, { text: reply }, { quoted: m });
  };
}
module.exports = { createMessageHandler };
