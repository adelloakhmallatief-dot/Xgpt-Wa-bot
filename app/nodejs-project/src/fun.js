'use strict';
// Command ringan tanpa jaringan.

/** Kalkulator aman (tanpa eval): + - * / ( ) dan desimal. null bila tidak valid. */
function calculate(input) {
  const tokens = String(input).replace(/,/g, '.').replace(/x/gi, '*').match(/\d+(\.\d+)?|\S/g) || [];
  if (!tokens.length || tokens.length > 100) return null;
  let i = 0;
  const factor = () => {
    const t = tokens[i++];
    if (t === '-') return -factor();
    if (t === '(') { const v = sum(); if (tokens[i++] !== ')') throw new Error(); return v; }
    if (!/^\d/.test(t || '')) throw new Error();
    return Number(t);
  };
  const term = () => {
    let v = factor();
    while (tokens[i] === '*' || tokens[i] === '/') v = tokens[i++] === '*' ? v * factor() : v / factor();
    return v;
  };
  const sum = () => {
    let v = term();
    while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + term() : v - term();
    return v;
  };
  try {
    const v = sum();
    return i === tokens.length && Number.isFinite(v) ? Number(v.toFixed(8)) : null;
  } catch { return null; }
}
const options = (text) => text.split('|').map((x) => x.trim()).filter(Boolean);
/** "10m", "2j", "1h" (hari) -> milidetik. */
function duration(text) {
  const m = /^(\d{1,3})(m|j|h)$/i.exec(text || '');
  return m && Number(m[1]) ? Number(m[1]) * { m: 60000, j: 3600000, h: 86400000 }[m[2].toLowerCase()] : null;
}
module.exports = { calculate, options, duration };
