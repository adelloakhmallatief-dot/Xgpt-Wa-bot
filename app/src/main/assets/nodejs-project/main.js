'use strict';
const path = require('path');
const { openStore } = require('./src/database');
const { createLogger } = require('./src/logging');
const { createEngine } = require('./src/engine');
const { serve } = require('./src/ipc');

const dataDir = process.argv[2] || path.join(__dirname, 'data');
const socketPath = process.argv[3] || path.join(dataDir, 'engine.sock');

const log = createLogger();
const store = openStore(dataDir);
const engine = createEngine({ store, log });

process.on('uncaughtException', (e) => log.error('uncaught: ' + e.message));
process.on('unhandledRejection', (e) => log.error('rejection: ' + ((e && e.message) || e)));

serve(socketPath, engine, log);
log.info('Engine aktif, Node ' + process.version);
