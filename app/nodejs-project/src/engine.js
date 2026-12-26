'use strict';

function createEngine({ store, log, accounts }) {
  function status() {
    return {
      state: store.get('paused', false) ? 'PAUSED' : 'ONLINE',
      accounts: accounts.list(),
      received: store.get('received', 0),
      commands: store.get('commands', 0),
      groups: accounts.groups(),
      logs: log.recent(),
    };
  }
  function handle(req) {
    switch (req && req.cmd) {
      case 'status': break;
      case 'pause': store.set('paused', true); log.info('Bot dijeda'); break;
      case 'resume': store.set('paused', false); log.info('Bot dilanjutkan'); break;
      case 'pair':
      case 'logout': {
        const error = req.cmd === 'pair' ? accounts.pair(req.phone) : accounts.logout(req.phone);
        if (error) return { error };
        break;
      }
      default: return { error: 'perintah tidak dikenal' };
    }
    return status();
  }
  return { handle };
}
module.exports = { createEngine };
