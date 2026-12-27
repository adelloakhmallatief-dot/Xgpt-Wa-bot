'use strict';
// Perakitan mesin bot, dipakai Android dan Windows.
const path = require('path');
const { createEngine } = require('./engine');
const { createAccounts } = require('./accounts');
const { createMessageHandler } = require('./commands');
const { createAI } = require('./ai');
const { createStreaks } = require('./streak');

function createApp({ dataDir, store, log, media }) {
  const ai = createAI({ getConfig: media.getConfig });
  const accounts = createAccounts({
    root: path.join(dataDir, 'sessions'),
    store,
    log,
    setup: ({ store, log, phone, peers }) => {
      const streaks = createStreaks({ store, log });
      const onMessage = createMessageHandler({ store, log, media, ai, streaks, phone, peers });
      const tick = async (sock) => { await streaks.tick(sock); await onMessage.remind(sock); await onMessage.extras.tick(sock); };
      return { onMessage, onParticipants: onMessage.protection.onParticipants, streaks: { tick } };
    },
  });
  accounts.resume();
  setInterval(() => { if (!store.get('paused', false)) accounts.tick(); }, 60000);
  return createEngine({ store, log, accounts });
}
module.exports = { createApp };
