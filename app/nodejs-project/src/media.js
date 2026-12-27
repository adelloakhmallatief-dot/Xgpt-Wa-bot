'use strict';
// Gambar diolah oleh Android (Kotlin). Android menyambung ke socket ini dan menerima tugas.
const fs = require('fs');
const net = require('net');
const path = require('path');

function createMedia({ socketPath, tmpDir, log, timeout = 20000 }) {
  let client = null;
  let next = 0;
  const waiting = new Map();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  try { fs.unlinkSync(socketPath); } catch {}

  const server = net.createServer((conn) => {
    client = conn;
    let buf = '';
    conn.setEncoding('utf8');
    conn.on('error', () => {});
    conn.on('close', () => { if (client === conn) client = null; });
    conn.on('data', (chunk) => {
      buf += chunk;
      let end;
      while ((end = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, end);
        buf = buf.slice(end + 1);
        try {
          const res = JSON.parse(line);
          waiting.get(res.id)?.(res);
        } catch (e) { log.error('Media: ' + e.message); }
      }
    });
  });
  server.listen(socketPath);

  function request(job, limit = timeout) {
    return new Promise((resolve, reject) => {
      if (!client) return reject(new Error('Pengolah gambar belum siap'));
      const id = ++next;
      const timer = setTimeout(() => { waiting.delete(id); reject(new Error('Pengolah gambar timeout')); }, limit);
      waiting.set(id, (res) => {
        clearTimeout(timer);
        waiting.delete(id);
        if (res.ok) resolve(res); else reject(new Error(res.error || 'Gagal mengolah gambar'));
      });
      client.write(JSON.stringify({ ...job, id }) + '\n');
    });
  }

  async function render(op, { input, text, count } = {}) {
    const limit = op === 'video' ? 90000 : timeout;
    const name = `${Date.now()}-${++next}`;
    const inPath = path.join(tmpDir, name + '.in');
    const outPath = path.join(tmpDir, name + '.out');
    if (input) fs.writeFileSync(inPath, input);
    try {
      await request({ op, input: input ? inPath : null, output: outPath, text, count }, limit);
      return fs.readFileSync(outPath);
    } finally {
      fs.rmSync(inPath, { force: true });
      fs.rmSync(outPath, { force: true });
    }
  }

  return {
    render,
    getConfig: () => request({ op: 'config' }),
    close: () => { client?.destroy(); server.close(); },
    server,
  };
}
module.exports = { createMedia };
