'use strict';

function createEngine({ store, log, connection }) {
  function status() {
    return {
      state: store.get('paused', false) ? 'PAUSED' : 'ONLINE',
      ...connection.status(),
      received: store.get('received', 0),
      commands: store.get('commands', 0),
      groups: new Set([...store.get('protected', []),
        ...Object.keys(store.get('streaks', {})).filter((j) => j.endsWith('@g.us'))]).size,
      logs: log.recent(),
    };
  }
  function handle(req) {
    switch (req && req.cmd) {
      case 'status': break;
      case 'pause': store.set('paused', true); log.info('Bot dijeda'); break;
      case 'resume': store.set('paused', false); log.info('Bot dilanjutkan'); break;
      case 'pair': {
        const error = connection.pair(req.phone);
        if (error) return { error };
        break;
      }
      case 'logout': connection.logout(); break;
      default: return { error: 'perintah tidak dikenal' };
    }
    return status();
  }
  return { handle };
}
module.exports = { createEngine };
