'use strict';

function createMessageHandler({ store, log }) {
  return async function onMessage(m, sock) {
    const jid = m.key?.remoteJid;
    if (!m.message || !jid || jid === 'status@broadcast') return;
    if (!m.key.fromMe) store.incr('received');
    const text = (m.message.conversation || m.message.extendedTextMessage?.text || '').trim();
    if (store.get('paused', false) || text.toLowerCase() !== '/.ping') return;
    store.incr('commands');
    log.info('Command /.ping');
    await sock.sendMessage(jid, { text: 'Pong 🏓' }, { quoted: m });
  };
}
module.exports = { createMessageHandler };
