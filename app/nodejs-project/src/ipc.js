'use strict';
const fs = require('fs');
const net = require('net');

// Unix socket di folder privat aplikasi: aplikasi lain tidak bisa mengaksesnya.
// Protokol: satu baris JSON masuk, satu baris JSON keluar.
function serve(socketPath, engine, log) {
  try { fs.unlinkSync(socketPath); } catch {}
  const server = net.createServer((conn) => {
    let buf = '';
    conn.setEncoding('utf8');
    conn.on('error', () => {});
    conn.on('data', (chunk) => {
      buf += chunk;
      if (buf.length > 65536) return conn.destroy();
      const end = buf.indexOf('\n');
      if (end < 0) return;
      let res;
      try { res = engine.handle(JSON.parse(buf.slice(0, end))); }
      catch (e) { res = { error: e.message }; }
      conn.end(JSON.stringify(res) + '\n');
    });
  });
  server.on('error', (e) => log.error('IPC: ' + e.message));
  server.listen(socketPath);
  return server;
}
module.exports = { serve };
