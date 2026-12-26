'use strict';
const path = require('path');
const { openStore } = require('./src/database');
const { createLogger } = require('./src/logging');
const { createEngine } = require('./src/engine');
const { serve } = require('./src/ipc');
const { createConnection } = require('./src/connection');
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
const streaks = createStreaks({ store, log });
const onMessage = createMessageHandler({
  store, log, media, streaks, ai: createAI({ getConfig: media.getConfig }),
});
const connection = createConnection({
  dir: path.join(dataDir, 'session'),
  log,
  onMessage,
  onParticipants: onMessage.protection.onParticipants,
});
const engine = createEngine({ store, log, connection });

process.on('uncaughtException', (e) => log.error('uncaught: ' + e.message));
process.on('unhandledRejection', (e) => log.error('rejection: ' + ((e && e.message) || e)));

serve(socketPath, engine, log);
connection.resume();
setInterval(() => {
  const sock = connection.socket();
  if (sock && !store.get('paused', false)) {
    streaks.tick(sock).catch((e) => log.error('Streak: ' + e.message));
  }
}, 60000);
log.info('Engine aktif, Node ' + process.version);
