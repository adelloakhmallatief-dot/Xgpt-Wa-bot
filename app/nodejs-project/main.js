'use strict';
const path = require('path');
const { openStore } = require('./src/database');
const { createLogger } = require('./src/logging');
const { createEngine } = require('./src/engine');
const { serve } = require('./src/ipc');
const { createAccounts } = require('./src/accounts');
const { createMessageHandler } = require('./src/commands');
const { createMedia } = require('./src/media');
const { createAI } = require('./src/ai');
const { createStreaks } = require('./src/streak');

const dataDir = process.argv[2] || path.join(__dirname, 'data');
const socketPath = process.argv[3] || path.join(dataDir, 'engine.sock');

const log = createLogger();
const store = openStore(dataDir);
const media = createMedia({
  socketPath: path.join(path.dirname(socketPath), 'media.sock'),
  tmpDir: path.join(dataDir, 'tmp'),
  log,
});
const ai = createAI({ getConfig: media.getConfig });
const accounts = createAccounts({
  root: path.join(dataDir, 'sessions'),
  store,
  log,
  setup: ({ store, log, phone, peers }) => {
    const streaks = createStreaks({ store, log });
    const onMessage = createMessageHandler({ store, log, media, ai, streaks, phone, peers });
    return { onMessage, onParticipants: onMessage.protection.onParticipants, streaks };
  },
});
const engine = createEngine({ store, log, accounts });

process.on('uncaughtException', (e) => log.error('uncaught: ' + e.message));
process.on('unhandledRejection', (e) => log.error('rejection: ' + ((e && e.message) || e)));

serve(socketPath, engine, log);
accounts.resume();
setInterval(() => { if (!store.get('paused', false)) accounts.tick(); }, 60000);
log.info('Engine aktif, Node ' + process.version);
