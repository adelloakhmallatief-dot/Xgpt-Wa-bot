'use strict';
const { app, BrowserWindow, ipcMain, dialog, safeStorage, utilityProcess, Tray, Menu,
  powerSaveBlocker, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const backup = require('./backup');

const smoke = process.env.XGPT_SMOKE === '1';
// Folder data tetap memakai nama lama agar sesi dan pengaturan tidak hilang.
app.setPath('userData', path.join(app.getPath('appData'), 'XGPT WhatsApp'));
if (smoke) app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'xgpt-')));
const userData = app.getPath('userData');
const dataDir = path.join(userData, 'data');
const keyFile = path.join(userData, 'apikey.bin');
const modelFile = path.join(userData, 'model.txt');

let win, painter, tray, engine, blocker, quitting = false;
let next = 0;
const pending = new Map();
let lastLogs = [];

const apiKey = () => (fs.existsSync(keyFile) ? safeStorage.decryptString(fs.readFileSync(keyFile)) : '');
const model = () => (fs.existsSync(modelFile) ? fs.readFileSync(modelFile, 'utf8') : 'openrouter/free');
function saveSettings(key, name) {
  fs.mkdirSync(userData, { recursive: true });
  if (key) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Enkripsi Windows tidak tersedia');
    fs.writeFileSync(keyFile, safeStorage.encryptString(key));
  }
  if (name !== undefined) fs.writeFileSync(modelFile, name || 'openrouter/free');
}

const hidden = { show: false, webPreferences: { backgroundThrottling: false } };
async function createPainter() {
  painter = new BrowserWindow({ ...hidden, webPreferences:
    { ...hidden.webPreferences, preload: path.join(__dirname, 'painter-preload.js') } });
  await painter.loadFile(path.join(__dirname, 'painter.html'));
}
const jobs = new Map();
ipcMain.on('painted', (_e, res) => { jobs.get(res.id)?.(res); jobs.delete(res.id); });
const paint = (job) => new Promise((resolve) => {
  jobs.set(job.id, resolve);
  painter.webContents.send('paint', job);
});

function start() {
  if (engine) return;
  const child = utilityProcess.fork(path.join(__dirname, 'worker.js'), [dataDir], { stdio: 'inherit' });
  engine = child;
  blocker = powerSaveBlocker.start('prevent-app-suspension');
  child.on('message', async (msg) => {
    if (msg.type === 'reply') { pending.get(msg.id)?.(msg.reply); pending.delete(msg.id); return; }
    if (msg.type !== 'job') return;
    let res;
    try {
      res = msg.op === 'config' ? { id: msg.id, ok: true, apiKey: apiKey(), model: model() } : await paint(msg);
    } catch (e) { res = { id: msg.id, ok: false, error: e.message }; }
    child.postMessage({ ...res, type: 'result' });
  });
  child.on('exit', () => {
    if (engine !== child) return;
    engine = null;
    if (blocker !== undefined) powerSaveBlocker.stop(blocker);
  });
}
function stop() {
  if (!engine) return Promise.resolve();
  const child = engine;
  engine = null;
  powerSaveBlocker.stop(blocker);
  return new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
}
function request(req) {
  if (!engine) return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = ++next;
    const timer = setTimeout(() => { pending.delete(id); resolve(null); }, 3000);
    pending.set(id, (reply) => { clearTimeout(timer); resolve(reply); });
    engine.postMessage({ type: 'request', id, request: req });
  });
}

ipcMain.handle('start', () => start());
ipcMain.handle('stop', () => stop());
ipcMain.handle('request', async (_e, req) => {
  const reply = await request(req);
  if (reply?.logs) lastLogs = reply.logs;
  return reply;
});
ipcMain.handle('settings', () => ({ hasKey: fs.existsSync(keyFile), model: model(), logs: lastLogs }));
ipcMain.handle('save', (_e, { key, model }) => saveSettings(key.trim(), model.trim()));
ipcMain.handle('export', async (_e, password) => {
  if (password.length < backup.MIN_PASSWORD) throw new Error(`Password minimal ${backup.MIN_PASSWORD} karakter`);
  const { filePath } = await dialog.showSaveDialog(win, { defaultPath: 'brankly-cadangan.brankly' });
  if (!filePath) return null;
  await stop();
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(filePath, backup.create(dataDir, { apiKey: apiKey(), model: model() }, password));
  return 'Cadangan tersimpan';
});
ipcMain.handle('import', async (_e, password) => {
  const { filePaths } = await dialog.showOpenDialog(win, { properties: ['openFile'] });
  if (!filePaths.length) return null;
  await stop();
  const settings = backup.restore(fs.readFileSync(filePaths[0]), dataDir, password);
  saveSettings(settings.apiKey, settings.model);
  return 'Data dipulihkan, tekan START';
});

/** Uji otomatis aplikasi jadi: mesin hidup dan pengolah gambar bekerja. */
async function runSmoke() {
  const check = (ok, what) => { if (!ok) throw new Error('Gagal: ' + what); console.log('OK ' + what); };
  const sticker = await paint({ id: 1, op: 'brat', text: 'halo dunia' });
  check(sticker.ok && Buffer.from(sticker.data).subarray(8, 12).toString() === 'WEBP', 'brat');
  const image = await paint({ id: 2, op: 'toimg', input: Buffer.from(sticker.data) });
  check(image.ok && Buffer.from(image.data).subarray(1, 4).toString() === 'PNG', 'toimg');
  check((await paint({ id: 3, op: 'streak', count: 7 })).ok, 'streak');
  check((await paint({ id: 4, op: 'sticker', input: Buffer.from(image.data) })).ok, 'sticker foto');
  const q = await paint({ id: 5, op: 'qbrat', text: 'satu dua tiga' });
  check(q.ok && Buffer.from(q.data).readUInt32LE(0) > 100, 'qbrat');
  check((await paint({ id: 6, op: 'dadu', count: 6 })).ok, 'dadu');
  start();
  let status = null;
  for (let i = 0; i < 20 && !status; i++) {
    await new Promise((r) => setTimeout(r, 500));
    status = await request({ cmd: 'status' });
  }
  check(status?.state === 'ONLINE', 'mesin');
  await stop();
  const file = path.join(userData, 'hasil.txt');
  fs.writeFileSync(file, 'ok');
  if (process.env.XGPT_SMOKE_OUT) fs.copyFileSync(file, process.env.XGPT_SMOKE_OUT);
}

function show() { win.show(); win.focus(); }
if (!smoke && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => show());
  app.whenReady().then(async () => {
    await createPainter();
    if (smoke) return runSmoke().then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
    win = new BrowserWindow({ width: 1080, height: 720, minWidth: 820, minHeight: 560,
      backgroundColor: '#0f1117', autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js') } });
    win.loadFile(path.join(__dirname, 'index.html'));
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Menutup jendela hanya menyembunyikan; bot tetap jalan di tray.
    win.on('close', (e) => { if (!quitting && engine) { e.preventDefault(); win.hide(); } else app.quit(); });
    const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 });
    tray = new Tray(icon);
    tray.setToolTip('Brankly WhatsApp');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Buka', click: show },
      { label: 'Keluar', click: () => app.quit() },
    ]));
    tray.on('click', show);
  });
  app.on('before-quit', () => { quitting = true; engine?.kill(); });
}
