'use strict';
// Mesin bot dipakai bersama dengan Android; disalin saat build.
const fs = require('fs');
const path = require('path');
const from = path.join(__dirname, '../app/nodejs-project/src');
const to = path.join(__dirname, 'engine');
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
