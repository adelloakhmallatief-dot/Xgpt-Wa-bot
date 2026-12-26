'use strict';
// Titik masuk Android.
const path = require('path');
const { openStore } = require('./src/database');
const { createLogger } = require('./src/logging');
const { createMedia } = require('./src/media');
const { createApp } = require('./src/app');
const { serve } = require('./src/ipc');

const dataDir = process.argv[2] || path.join(__dirname, 'data');
const socketPath = process.argv[3] || path.join(dataDir, 'engine.sock');

const log = createLogger();
const store = openStore(dataDir);
process.on('uncaughtException', (e) => log.error('uncaught: ' + e.message));
process.on('unhandledRejection', (e) => log.error('rejection: ' + ((e && e.message) || e)));

const media = createMedia({
  socketPath: path.join(path.dirname(socketPath), 'media.sock'),
  tmpDir: path.join(dataDir, 'tmp'),
  log,
});
serve(socketPath, createApp({ dataDir, store, log, media }), log);
log.info('Engine aktif, Node ' + process.version);
