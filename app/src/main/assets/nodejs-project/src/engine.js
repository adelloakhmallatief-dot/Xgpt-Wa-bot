'use strict';

function createEngine({ store, log }) {
  function status() {
    return {
      state: store.get('paused', false) ? 'PAUSED' : 'ONLINE',
      whatsapp: 'Belum tersambung (Tahap 4)',
      received: store.get('received', 0),
      commands: store.get('commands', 0),
      groups: store.get('groups', 0),
      logs: log.recent(),
    };
  }
  function handle(req) {
    switch (req && req.cmd) {
      case 'status': break;
      case 'pause': store.set('paused', true); log.info('Bot dijeda'); break;
      case 'resume': store.set('paused', false); log.info('Bot dilanjutkan'); break;
      default: return { error: 'perintah tidak dikenal' };
    }
    return status();
  }
  return { handle };
}
module.exports = { createEngine };
