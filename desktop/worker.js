'use strict';
// Mesin bot berjalan di proses terpisah; STOP = matikan proses, sama seperti di Android.
const path = require('path');
const { openStore } = require('./engine/database');
const { createLogger } = require('./engine/logging');
const { createApp } = require('./engine/app');

const port = process.parentPort;
const dataDir = process.argv[2];
const log = createLogger();
const waiting = new Map();
let next = 0;

function ask(job) {
  return new Promise((resolve, reject) => {
    const id = ++next;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error('Pengolah gambar timeout')); }, 90000);
    waiting.set(id, (res) => {
      clearTimeout(timer);
      if (res.ok) resolve(res); else reject(new Error(res.error));
    });
    port.postMessage({ type: 'job', id, ...job });
  });
}
const media = {
  render: async (op, args = {}) => Buffer.from((await ask({ op, ...args })).data),
  getConfig: () => ask({ op: 'config' }),
};

process.on('uncaughtException', (e) => log.error('uncaught: ' + e.message));
process.on('unhandledRejection', (e) => log.error('rejection: ' + ((e && e.message) || e)));

const engine = createApp({ dataDir, store: openStore(dataDir), log, media });
port.on('message', ({ data }) => {
  if (data.type === 'result') {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  } else if (data.type === 'request') {
    port.postMessage({ type: 'reply', id: data.id, reply: engine.handle(data.request) });
  }
});
log.info('Engine aktif, Node ' + process.version);
