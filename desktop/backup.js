'use strict';
// Format sama dengan Android (Backup.kt): "XGPT1" + salt(16) + iv(12) + zip AES-256-GCM + tag(16).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate');

const MAGIC = Buffer.from('XGPT1');
const MIN_PASSWORD = 8;
const keyOf = (password, salt) => crypto.pbkdf2Sync(password, salt, 210000, 32, 'sha256');

function create(dataDir, { apiKey, model }, password) {
  if (password.length < MIN_PASSWORD) throw new Error(`Password minimal ${MIN_PASSWORD} karakter`);
  const files = { apikey: strToU8(apiKey), model: strToU8(model) };
  const walk = (dir, prefix) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory() && !(prefix === 'data/' && e.name === 'tmp')) walk(path.join(dir, e.name), prefix + e.name + '/');
      else if (e.isFile()) files[prefix + e.name] = fs.readFileSync(path.join(dir, e.name));
    }
  };
  walk(dataDir, 'data/');
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyOf(password, salt), iv);
  return Buffer.concat([MAGIC, salt, iv, cipher.update(zipSync(files)), cipher.final(), cipher.getAuthTag()]);
}

function restore(file, dataDir, password) {
  if (file.length < 49 || !file.subarray(0, 5).equals(MAGIC)) throw new Error('Bukan file cadangan Brankly');
  let plain;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', keyOf(password, file.subarray(5, 21)), file.subarray(21, 33));
    d.setAuthTag(file.subarray(file.length - 16));
    plain = Buffer.concat([d.update(file.subarray(33, file.length - 16)), d.final()]);
  } catch { throw new Error('Password salah atau file rusak'); }
  const staging = dataDir + '-restore';
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  const settings = { apiKey: '', model: '' };
  for (const [name, bytes] of Object.entries(unzipSync(plain))) {
    if (name === 'apikey') settings.apiKey = strFromU8(bytes);
    else if (name === 'model') settings.model = strFromU8(bytes);
    else if (name.startsWith('data/') && !name.endsWith('/')) {
      const out = path.resolve(staging, name.slice(5));
      if (!out.startsWith(path.resolve(staging) + path.sep)) throw new Error('File cadangan tidak aman');
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, bytes);
    }
  }
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.renameSync(staging, dataDir);
  return settings;
}
module.exports = { create, restore, MIN_PASSWORD };
