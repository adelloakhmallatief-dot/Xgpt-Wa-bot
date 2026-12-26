'use strict';
const MAX = 100;
const SECRET = /(sk-[A-Za-z0-9_-]{8,}|Bearer\s+\S+)/g;

function createLogger() {
  const lines = [];
  function add(level, msg) {
    const time = new Date().toISOString().slice(11, 19);
    const line = `${time}Z ${level} ${String(msg).replace(SECRET, '***')}`;
    lines.push(line);
    if (lines.length > MAX) lines.shift();
    console.log(line);
  }
  return {
    info: (m) => add('INFO', m),
    error: (m) => add('ERROR', m),
    recent: () => lines.slice(-30),
  };
}
module.exports = { createLogger };
