'use strict';
// Pembantu membaca pesan dan identitas WhatsApp.

function unwrap(message) {
  let m = message;
  while (m) {
    const inner = m.ephemeralMessage?.message || m.documentWithCaptionMessage?.message;
    if (!inner) break;
    m = inner;
  }
  return m || {};
}
const textOf = (m) => (m.conversation || m.extendedTextMessage?.text
  || m.imageMessage?.caption || m.videoMessage?.caption || '').trim();
const contextOf = (m) => (m.extendedTextMessage || m.imageMessage || m.stickerMessage
  || m.videoMessage)?.contextInfo || {};
/** 628x:12@s.whatsapp.net -> 628x@s.whatsapp.net */
const bare = (jid) => String(jid || '').replace(/:\d+(?=@)/, '');
const idsOf = (p) => (typeof p === 'string' ? [p] : [p?.id, p?.lid, p?.phoneNumber])
  .filter(Boolean).map(bare);
const overlaps = (a, b) => a.some((x) => b.includes(x));

/** Metadata grup dengan cache singkat supaya tidak kena batas WhatsApp. */
function createGroups(now = Date.now) {
  const cache = new Map();
  return {
    async get(sock, jid) {
      const hit = cache.get(jid);
      if (hit && now() - hit.t < 60000) return hit.meta;
      const meta = await sock.groupMetadata(jid);
      cache.set(jid, { t: now(), meta });
      return meta;
    },
    drop: (jid) => cache.delete(jid),
  };
}
const find = (meta, ids) => meta.participants.find((p) => overlaps(idsOf(p), ids));
const botIds = (sock) => [sock.user?.id, sock.user?.lid].filter(Boolean).map(bare);

module.exports = { unwrap, textOf, contextOf, bare, idsOf, overlaps, createGroups, find, botIds };
