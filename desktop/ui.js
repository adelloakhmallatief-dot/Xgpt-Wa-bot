'use strict';
const $ = (id) => document.getElementById(id);
let shown = '';
let timer;
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { $('toast').hidden = true; }, 4000);
}
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || '' });

function accounts(list) {
  const snapshot = JSON.stringify(list);
  if (snapshot === shown) return;
  shown = snapshot;
  $('accounts').replaceChildren(...list.map((a) => {
    const info = el('div', '');
    info.append(el('div', '+' + a.phone), el('div', a.whatsapp, 'dim'));
    if (a.pairingCode) info.append(el('div', a.pairingCode, 'code'));
    const remove = el('button', 'Hapus');
    remove.onclick = () => {
      if (confirm(`Hapus session +${a.phone}? Kamu harus pairing ulang.`)) send({ cmd: 'logout', phone: a.phone });
    };
    const row = el('div', '', 'account');
    row.append(info, remove);
    return row;
  }));
}
function render(r) {
  $('state').textContent = r ? r.state : 'OFFLINE';
  accounts(r ? r.accounts : []);
  if (!r) return;
  for (const k of ['received', 'commands', 'groups']) $(k).textContent = r[k];
  $('logs').textContent = r.logs.join('\n');
}
async function send(req) {
  const r = await xgpt.request(req);
  if (!r) return toast('Tekan START dulu');
  if (r.error) return toast(r.error);
  render(r);
}

const actions = {
  start: () => xgpt.start(),
  stop: () => xgpt.stop(),
  pause: () => send({ cmd: 'pause' }),
  resume: () => send({ cmd: 'resume' }),
  pair: () => send({ cmd: 'pair', phone: $('phone').value }),
  save: async () => {
    await xgpt.save({ key: $('key').value, model: $('model').value });
    $('key').value = '';
    toast('Tersimpan');
  },
  export: async () => toast(await xgpt.export($('password').value) || 'Dibatalkan'),
  import: async () => {
    if (!confirm('Impor akan mengganti data sekarang. Lanjut?')) return;
    toast(await xgpt.import($('password').value) || 'Dibatalkan');
    await load();
  },
};
document.querySelectorAll('[data-act]').forEach((button) => {
  button.onclick = () => Promise.resolve(actions[button.dataset.act]())
    .catch((e) => toast(e.message.replace(/^Error invoking[^:]*: (Error: )?/, '')));
});
async function load() {
  const s = await xgpt.settings();
  $('model').value = s.model;
  if (s.hasKey) $('key').placeholder = 'API key tersimpan (isi untuk ganti)';
}
load();
setInterval(async () => render(await xgpt.request({ cmd: 'status' })), 2000);
