'use strict';
const path = require('path');
const { openStore } = require('./src/database');
const { createLogger } = require('./src/logging');
const { createEngine } = require('./src/engine');
const { serve } = require('./src/ipc');
const { createConnection } = require('./src/connection');
const { createMessageHandler } = require('./src/commands');

const dataDir = process.argv[2] || path.join(__dirname, 'data');
const socketPath = process.argv[3] || path.join(dataDir, 'engine.sock');

const log = createLogger();
const store = openStore(dataDir);
const connection = createConnection({
  dir: path.join(dataDir, 'session'),
  log,
  onMessage: createMessageHandler({ store, log }),
});
const engine = createEngine({ store, log, connection });

process.on('uncaughtException', (e) => log.error('uncaught: ' + e.message));
process.on('unhandledRejection', (e) => log.error('rejection: ' + ((e && e.message) || e)));

serve(socketPath, engine, log);
connection.resume();
log.info('Engine aktif, Node ' + process.version);
